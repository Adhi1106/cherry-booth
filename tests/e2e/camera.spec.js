import { expect, test } from '@playwright/test';
import { loadDemo, message, watchErrors } from './helpers.js';

const activeLabel = page => page.evaluate(() =>
  document.getElementById('camera-video').srcObject?.getVideoTracks()[0]?.label ?? null);

test('counts down from the chosen timer and remembers it', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: '3 second timer' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '5 second timer' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '5 second timer' })).toHaveAttribute('aria-pressed', 'true');

  await loadDemo(page);
  await page.getByRole('tab', { name: 'Photos' }).click();
  await page.getByRole('button', { name: 'Photo 3', exact: true }).click();
  await page.getByRole('button', { name: 'Retake' }).click();
  await expect(page.locator('#pose-count')).toHaveText('5');
  await expect(page.getByRole('button', { name: '10 second timer' })).toBeDisabled();
  await expect(page.locator('#pose-count')).toHaveText('1', { timeout: 8000 });
  await expect(message(page)).toHaveText('Photo 3 replaced.', { timeout: 5000 });
  expect(errors).toEqual([]);
});

test('plays a synthesised shutter sound unless muted, and remembers the choice', async ({ page }) => {
  await page.addInitScript(() => {
    window.bursts = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.bursts += 1;
      return start.apply(this, args);
    };
  });
  const errors = watchErrors(page);
  const audioRequests = [];
  page.on('request', request => {
    if (request.resourceType() === 'media' || /\.(mp3|wav|ogg|m4a)(\?|$)/.test(request.url())) audioRequests.push(request.url());
  });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Shutter sound' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  await loadDemo(page);
  await page.getByRole('tab', { name: 'Photos' }).click();
  await page.getByRole('button', { name: 'Photo 1', exact: true }).click();
  await page.getByRole('button', { name: 'Retake' }).click();
  await expect(message(page)).toHaveText('Photo 1 replaced.', { timeout: 10_000 });
  expect(await page.evaluate(() => window.bursts)).toBe(2);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(message(page)).toHaveText('Shutter sound off.');
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Start camera' }).click();
  await page.getByRole('button', { name: 'Take 3 photos' }).click();
  await expect(page.locator('#shot-total')).toHaveText('1 / 3 photos', { timeout: 10_000 });
  expect(await page.evaluate(() => window.bursts)).toBe(0);
  expect(audioRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('lists cameras, switches between them and flips', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Flip camera' })).toBeHidden();
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.locator('#camera-state-text')).toHaveText('Camera on');

  const picker = page.getByLabel('Camera', { exact: true });
  await expect(picker).toBeVisible();
  await expect(picker.locator('option')).toHaveCount(2);
  const first = await activeLabel(page);
  const labels = await picker.locator('option').allTextContents();
  expect(labels).toContain(first);
  const other = labels.find(label => label !== first);

  await picker.selectOption({ label: other });
  await expect.poll(() => activeLabel(page)).toBe(other);
  await expect(page.locator('#camera-state-text')).toHaveText('Camera on');
  await expect(message(page)).toHaveText(`Switched to ${other}.`);

  await page.getByRole('button', { name: 'Flip camera' }).click();
  await expect.poll(() => activeLabel(page)).toBe(first);
  await expect(picker).toHaveValue(/.+/);

  // The chosen camera is used again next time, and still takes photos.
  await page.reload();
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect.poll(() => activeLabel(page)).toBe(first);
  await page.getByRole('button', { name: 'Take 3 photos' }).click();
  await expect(page.getByRole('button', { name: 'Flip camera' })).toBeDisabled();
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos', { timeout: 20_000 });
  expect(errors).toEqual([]);
});

test('falls back when the remembered camera is gone', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cherry-booth-prefs', JSON.stringify({ deviceId: 'unplugged-camera' }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.locator('#camera-state-text')).toHaveText('Camera on');
});
