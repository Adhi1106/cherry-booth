import { expect, test } from '@playwright/test';
import { note, watchErrors } from './helpers.js';

// Writes a session and a gallery strip exactly as the first released version stored them:
// database "cherry-booth" version 1, no layout, theme or version fields.
async function seedVersionOne(page) {
  await page.goto('/manifest.webmanifest');
  await page.evaluate(async () => {
    const jpeg = color => new Promise(resolve => {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 600;
      const context = canvas.getContext('2d');
      context.fillStyle = color;
      context.fillRect(0, 0, 900, 600);
      canvas.toBlob(resolve, 'image/jpeg', 0.92);
    });
    const png = await new Promise(resolve => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 2700;
      canvas.toBlob(resolve, 'image/png');
    });
    const oldState = async caption => ({
      photos: [
        { blob: await jpeg('#c00000'), crop: { zoom: 1.5, x: 0.2, y: -0.3 } },
        { blob: await jpeg('#00c000'), crop: { zoom: 1, x: 0, y: 0 } },
        { blob: await jpeg('#0000c0'), crop: { zoom: 1, x: 0, y: 0 } },
      ],
      stickers: [{ type: 'heart', label: 'Heart', x: 105, y: 310, size: 120, angle: 15 }],
      strengths: [0, 100, 60, 100, 100, 100],
      paper: 'Mint', filter: 'Blush', caption, showDate: true,
      takenAt: new Date('2026-05-04T10:00:00Z'), photoSource: 'camera', stripId: null,
    });
    const database = await new Promise((resolve, reject) => {
      const request = indexedDB.open('cherry-booth', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('session');
        request.result.createObjectStore('strips', { keyPath: 'id', autoIncrement: true });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const session = await oldState('old session');
    const strip = { savedAt: Date.UTC(2026, 4, 4), image: png, state: await oldState('old strip') };
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(['session', 'strips'], 'readwrite');
      transaction.objectStore('session').put(session, 'current');
      transaction.objectStore('strips').put(strip);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  });
}

test('opens a session and a gallery strip saved by the first version', async ({ page }) => {
  await seedVersionOne(page);
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(note(page)).toHaveText('Picked up where you left off.');
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos');
  await expect(page.locator('.strip-sticker')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Paper' }).click();
  await expect(page.getByLabel('Caption')).toHaveValue('old session');
  await expect(page.getByRole('button', { name: 'Mint' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('tab', { name: 'Filters' }).click();
  await expect(page.getByRole('button', { name: 'Blush', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#filter-strength')).toHaveValue('60');

  await page.getByRole('button', { name: 'My strips' }).click();
  const item = page.locator('#gallery-grid li');
  await expect(item).toHaveCount(1);
  await item.getByRole('button', { name: 'Edit' }).click();
  await expect(note(page)).toHaveText('Opened from My strips.');
  await expect(page.getByLabel('Caption')).toHaveValue('old strip');
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos');

  // Saving it again updates the same record rather than adding one.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save strip' }).click();
  await download;
  await expect(note(page)).toHaveText('Saved. A copy is in My strips.');
  await page.getByRole('button', { name: 'My strips' }).click();
  await expect(item).toHaveCount(1);
  expect(errors).toEqual([]);
});
