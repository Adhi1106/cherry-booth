import { expect, test } from '@playwright/test';
import { loadDemo, note, watchErrors } from './helpers.js';

test('hides Share where files cannot be shared', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
  await page.goto('/');
  await loadDemo(page);
  await expect(page.getByRole('button', { name: 'Share' })).toBeHidden();
});

// Headless Chromium has no share sheet, so the Web Share API is replaced with a recorder.
// This covers everything up to the hand-off to the operating system.
test('shares the strip as a PNG file and keeps a copy', async ({ page }) => {
  await page.addInitScript(() => {
    window.shared = [];
    Object.defineProperty(navigator, 'canShare', { value: data => Boolean(data?.files?.length), configurable: true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async data => {
        const [file] = data.files;
        const bitmap = await createImageBitmap(file);
        window.shared.push({ title: data.title, name: file.name, type: file.type, size: file.size, width: bitmap.width, height: bitmap.height });
        if (window.rejectShare) throw new DOMException('closed', window.rejectShare);
      },
    });
  });
  const errors = watchErrors(page);
  await page.goto('/');
  await loadDemo(page);
  const share = page.getByRole('button', { name: 'Share' });
  await expect(share).toBeVisible();
  await share.click();
  await expect(note(page)).toHaveText('Shared. A copy is in My strips.');
  const [shared] = await page.evaluate(() => window.shared);
  expect(shared).toMatchObject({ title: 'Cherry Booth', name: 'cherry-booth-strip.png', type: 'image/png', width: 1200, height: 2700 });
  expect(shared.size).toBeGreaterThan(10_000);

  // Closing the share sheet is not an error; a real failure points to Save instead.
  await page.evaluate(() => { window.rejectShare = 'AbortError'; });
  await share.click();
  await expect(note(page)).toHaveText('Shared. A copy is in My strips.');
  await page.evaluate(() => { window.rejectShare = 'NotAllowedError'; });
  await share.click();
  await expect(note(page)).toHaveText('Sharing didn’t open here. Save the strip instead.');
  expect(errors).toEqual([]);
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    }
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Say cheese!' })).toBeVisible();
  await loadDemo(page);
  await page.getByRole('button', { name: 'Add heart sticker' }).click();
  await expect(page.locator('.strip-sticker')).toHaveCount(1);
  const fontsLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('700 20px Pixelify');
  });
  expect(fontsLoaded).toBe(true);
  await context.setOffline(false);
});
