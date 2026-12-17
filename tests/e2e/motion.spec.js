import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { loadDemo, note, openAnimation, png, watchErrors } from './helpers.js';

const save = page => page.getByRole('button', { name: 'Save animation' });
const format = page => page.getByLabel('Animation');

async function download(page, action) {
  const [file] = await Promise.all([page.waitForEvent('download'), action()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

test('animation needs a camera burst, and says so for the demo and uploads', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await openAnimation(page);
  await expect(save(page)).toBeDisabled();
  await loadDemo(page);
  await expect(save(page)).toBeDisabled();
  await expect(page.locator('#motion-hint')).toContainText('Take or retake one');
  await expect(page.getByRole('button', { name: 'Save strip' })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('records a burst with each shot and saves a looping GIF and video', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start camera' }).click();
  await page.getByRole('button', { name: 'Take 3 photos' }).click();
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos', { timeout: 30_000 });
  await expect(save(page)).toBeHidden();
  await openAnimation(page);
  await expect(save(page)).toBeEnabled();
  await expect(page.locator('#motion-hint')).toContainText('A loop of about a second and a half');

  // Bursts are small: a handful of frames no longer than 320 pixels.
  const options = await format(page).locator('option').allTextContents();
  expect(options).toContain('GIF');

  await format(page).selectOption('gif');
  const gif = await download(page, () => save(page).click());
  expect(gif.name).toBe('cherry-booth-strip.gif');
  expect(gif.bytes.subarray(0, 6).toString('latin1')).toBe('GIF89a');
  expect(gif.bytes.readUInt16LE(6)).toBe(240);
  expect(gif.bytes.readUInt16LE(8)).toBe(540);
  let frames = 0;
  for (let at = 0; at < gif.bytes.length - 8; at += 1) {
    if (gif.bytes[at] === 0x21 && gif.bytes[at + 1] === 0xf9 && gif.bytes[at + 2] === 4 && gif.bytes[at + 7] === 0 && gif.bytes[at + 8] === 0x2c) frames += 1;
  }
  expect(frames).toBeGreaterThanOrEqual(6);
  expect(frames).toBeLessThanOrEqual(14);
  await expect(note(page)).toHaveText('Animation saved as GIF.');
  // Chromium decodes the GIF it was given: it is a real, animated image of the right size.
  const decoded = await page.evaluate(async bytes => {
    const decoder = new ImageDecoder({ data: new Uint8Array(bytes), type: 'image/gif' });
    await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack;
    const { image } = await decoder.decode({ frameIndex: track.frameCount - 1 });
    return { frames: track.frameCount, animated: track.animated, loops: track.repetitionCount, width: image.displayWidth, height: image.displayHeight };
  }, Array.from(gif.bytes));
  expect(decoded).toEqual({ frames, animated: true, loops: Infinity, width: 240, height: 540 });

  if (options.includes('WebM video')) {
    await format(page).selectOption('webm');
    const video = await download(page, () => save(page).click());
    expect(video.name).toBe('cherry-booth-strip.webm');
    expect(video.bytes.readUInt32BE(0)).toBe(0x1a45dfa3);
    expect(video.bytes.length).toBeGreaterThan(5000);
    const played = await page.evaluate(async bytes => {
      const player = document.createElement('video');
      player.muted = true;
      player.src = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'video/webm' }));
      await new Promise((resolve, reject) => {
        player.addEventListener('loadeddata', resolve, { once: true });
        player.addEventListener('error', () => reject(new Error('video did not load')), { once: true });
      });
      return { width: player.videoWidth, height: player.videoHeight };
    }, Array.from(video.bytes));
    expect(played).toEqual({ width: 426, height: 960 });
  }
  if (options.includes('MP4 video')) {
    await format(page).selectOption('mp4');
    const video = await download(page, () => save(page).click());
    expect(video.name).toBe('cherry-booth-strip.mp4');
    expect(video.bytes.subarray(4, 8).toString('latin1')).toBe('ftyp');
    expect(video.bytes.length).toBeGreaterThan(5000);
  }
  expect(options.includes('MP4 video') || options.includes('WebM video')).toBe(true);
  if (!options.includes('MP4 video')) await expect(page.locator('#motion-hint')).toContainText('WebM');

  // Bursts survive a reload, and a replaced photo simply stays still.
  await page.waitForTimeout(1200);
  await page.reload();
  await openAnimation(page);
  await expect(save(page)).toBeEnabled();
  await page.getByRole('tab', { name: 'Photos' }).click();
  await page.getByRole('button', { name: 'Photo 1', exact: true }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Replace', exact: true }).click()]);
  await chooser.setFiles(png());
  await expect(page.locator('#motion-hint')).toContainText('2 of 3 photos move');
  const still = await page.evaluate(() => document.getElementById('save-strip').disabled);
  expect(still).toBe(false);
  expect(errors).toEqual([]);
});
