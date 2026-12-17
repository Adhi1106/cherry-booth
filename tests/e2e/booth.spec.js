import { expect, test } from '@playwright/test';
import { loadDemo, message, note, png, stripPixel, watchErrors, goStep } from './helpers.js';

let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
  await page.goto('/');
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

test('takes a full strip with the camera', async ({ page }) => {
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.locator('#camera-state-text')).toHaveText('Camera on');
  await page.getByRole('button', { name: 'Take 3 photos' }).click();
  await expect(page.locator('#pose')).toBeVisible();
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos', { timeout: 20_000 });
  await expect(page.locator('#camera-state-text')).toHaveText('Camera off');
  await expect(page.getByRole('button', { name: 'Save strip' })).toBeEnabled();
  // The fake camera is not black: the first frame holds a real picture.
  const [r, g, b] = await stripPixel(page, 300, 200);
  expect(r + g + b).toBeGreaterThan(30);
});

test('cancels a capture without changing the strip', async ({ page }) => {
  await page.getByRole('button', { name: 'Start camera' }).click();
  await page.getByRole('button', { name: 'Take 3 photos' }).click();
  await page.getByRole('button', { name: 'Cancel capture' }).click();
  await expect(page.locator('#camera-message')).toHaveText('Capture canceled.');
  await expect(page.locator('#shot-total')).toHaveText('0 / 3 photos');
});

test('retakes a single photo', async ({ page }) => {
  await loadDemo(page);
  const before = await stripPixel(page, 300, 600);
  await page.getByRole('tab', { name: 'Photos' }).click();
  await page.getByRole('button', { name: 'Photo 2', exact: true }).click();
  await page.getByRole('button', { name: 'Retake' }).click();
  await expect(message(page)).toHaveText('Photo 2 replaced.', { timeout: 15_000 });
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos');
  expect(await stripPixel(page, 300, 600)).not.toEqual(before);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await stripPixel(page, 300, 600)).toEqual(before);
});

test('replaces one photo with an upload and adds photos from files', async ({ page }) => {
  await page.locator('#photo-files').setInputFiles([png('#ff0000'), png('#00ff00')]);
  await expect(page.locator('#shot-total')).toHaveText('2 / 3 photos');
  await page.locator('#photo-files').setInputFiles([png('#0000ff')]);
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos');
  expect(await stripPixel(page, 300, 1000)).toEqual([0, 0, 255, 255]);

  await page.getByRole('tab', { name: 'Photos' }).click();
  await page.getByRole('button', { name: 'Photo 1', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await (await chooser).setFiles(png('#ffff00'));
  await expect(message(page)).toHaveText('Photo 1 replaced.');
  expect(await stripPixel(page, 300, 200)).toEqual([255, 255, 0, 255]);
  expect(await stripPixel(page, 300, 600)).toEqual([0, 255, 0, 255]);

  // A file that is not a picture leaves the strip alone and says so.
  const again = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await (await again).setFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await expect(page.locator('#camera-message')).toContainText('couldn’t open');
  expect(await stripPixel(page, 300, 200)).toEqual([255, 255, 0, 255]);
});

test('zooms and moves a photo, and undo brings it back', async ({ page }) => {
  await loadDemo(page);
  const before = await stripPixel(page, 300, 200);
  await page.getByRole('button', { name: /^Photo 1\. Select/ }).click();
  await expect(page.locator('#photo-tools')).toBeVisible();
  await page.locator('#photo-zoom').fill('220');
  await expect(page.locator('#photo-zoom-value')).toHaveText('220%');
  await page.getByRole('button', { name: /^Photo 1\. Select/ }).press('ArrowDown');
  await expect.poll(() => stripPixel(page, 300, 200)).not.toEqual(before);
  await page.getByRole('button', { name: 'Reset crop' }).click();
  await expect.poll(() => stripPixel(page, 300, 200)).toEqual(before);
});

test('adds, moves and removes a sticker drawn on the canvas', async ({ page }) => {
  const blank = await stripPixel(page, 105, 310);
  await page.getByRole('button', { name: 'Add heart sticker' }).click();
  const handle = page.getByRole('button', { name: 'Heart sticker. Use arrow keys to move.' });
  await expect(handle).toBeFocused();
  await expect(handle.locator('canvas')).toHaveCount(0);
  expect(await stripPixel(page, 105, 310)).not.toEqual(blank);

  await handle.press('ArrowRight');
  await handle.press('ArrowRight');
  await handle.press('ArrowRight');
  await handle.press('ArrowRight');
  await handle.press('ArrowRight');
  await expect.poll(() => stripPixel(page, 105, 310)).toEqual(blank);
  expect(await stripPixel(page, 215, 310)).not.toEqual(blank);

  // Dragging with the pointer moves the drawing too.
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 60, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => stripPixel(page, 215, 310)).toEqual(blank);

  await page.locator('#sticker-size').fill('200');
  await expect(page.locator('#sticker-size-value')).toHaveText('200%');
  await handle.press('Delete');
  await expect(page.locator('.strip-sticker')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.strip-sticker')).toHaveCount(1);
});

test('undo steps back and start over can be undone', async ({ page }) => {
  await loadDemo(page);
  await page.getByRole('tab', { name: 'Paper' }).click();
  await page.getByLabel('Caption').fill('hello there');
  await page.getByRole('button', { name: 'Mint' }).click();
  await expect.poll(() => stripPixel(page, 3, 3)).toEqual([0xde, 0xf3, 0xdf, 255]);
  await page.keyboard.press('Control+z');
  await expect.poll(() => stripPixel(page, 3, 3)).toEqual([0xff, 0xfa, 0xf4, 255]);
  await expect(page.getByLabel('Caption')).toHaveValue('hello there');

  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.locator('#shot-total')).toHaveText('0 / 3 photos');
  await expect(page.getByLabel('Caption')).toHaveValue('');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos');
  await expect(page.getByLabel('Caption')).toHaveValue('hello there');
});

test('restores the strip in progress after a reload', async ({ page }) => {
  await loadDemo(page);
  await page.getByRole('button', { name: 'Add bow sticker' }).click();
  await page.getByRole('tab', { name: 'Paper' }).click();
  await page.getByLabel('Caption').fill('autosaved');
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(note(page)).toHaveText('Picked up where you left off.');
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos');
  await expect(page.locator('.strip-sticker')).toHaveCount(1);
  await expect(page.getByLabel('Caption')).toHaveValue('autosaved');
});

test('saves to My strips, reopens and deletes', async ({ page }) => {
  await loadDemo(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save strip' }).click();
  expect((await download).suggestedFilename()).toBe('cherry-booth-strip.png');
  await expect(note(page)).toHaveText('Saved. A copy is in My strips.');

  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'My strips' }).click();
  const item = page.locator('#gallery-grid li');
  await expect(item).toHaveCount(1);
  const size = await item.locator('img').evaluate(async image => {
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  });
  expect(size).toEqual([1200, 2700]);
  await item.getByRole('button', { name: 'Edit' }).click();
  await expect(note(page)).toHaveText('Opened from My strips.');
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos');

  await page.getByRole('button', { name: 'My strips' }).click();
  await item.getByRole('button', { name: 'Delete' }).click();
  await expect(item).toHaveCount(1);
  await item.getByRole('button', { name: 'Delete for good?' }).click();
  await expect(item).toHaveCount(0);
  await expect(page.locator('#gallery-empty')).toBeVisible();
});

test('fits a 375px screen and a 320px screen without sideways scrolling', async ({ page }) => {
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await goStep(page, 'Photos');
    await loadDemo(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole('button', { name: 'Save strip' })).toBeVisible();
  }
});

test('has social preview tags, a manifest and icons', async ({ page, request }) => {
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og\.png$/);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  for (const path of ['/og.png', ...manifest.icons.map(icon => icon.src), '/fonts/pixelify-sans.woff2', '/fonts/dm-sans.woff2']) {
    expect((await request.get(path)).ok(), path).toBe(true);
  }
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return performance.getEntriesByType('resource').map(entry => entry.name).filter(name => /\.(ttf|otf|woff2?)$/.test(name));
  });
  expect(fonts.length).toBeGreaterThan(0);
  for (const font of fonts) expect(font).toMatch(/\.woff2$/);
});
