import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { loadDemo, note, png, stripPixel, watchErrors } from './helpers.js';

const layoutButton = (page, name) => page.locator('#layout-options').getByRole('button', { name: new RegExp(`^${name}`) });
const canvasSize = page => page.evaluate(() => {
  const canvas = document.getElementById('strip-canvas');
  return [canvas.width, canvas.height];
});

let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
  await page.goto('/');
});
test.afterEach(() => expect(errors).toEqual([]));

test('switches between all five layouts and exports each at 2x', async ({ page }) => {
  const expected = [
    ['3-photo strip', 3, [600, 1350]], ['4-photo strip', 4, [600, 1800]], ['2 × 2 grid', 4, [1000, 1250]],
    ['Single polaroid', 1, [800, 960]], ['9:16 story', 2, [720, 1280]],
  ];
  await expect(layoutButton(page, '3-photo strip')).toHaveAttribute('aria-pressed', 'true');
  for (const [name, count, size] of expected) {
    await layoutButton(page, name).click();
    await expect(layoutButton(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#shot-total')).toContainText(`/ ${count} photos`);
    expect(await canvasSize(page)).toEqual(size);
    await expect(page.locator('#photo-picker button')).toHaveCount(count);
    await loadDemo(page);
    await expect(page.locator('#shot-total')).toHaveText(`${count} / ${count} photos`);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save strip' }).click();
    const path = await (await download).path();
    // Width and height sit at fixed offsets in a PNG header.
    const header = readFileSync(path);
    const exported = [header.readUInt32BE(16), header.readUInt32BE(20)];
    expect(exported).toEqual([size[0] * 2, size[1] * 2]);
    await page.getByRole('button', { name: 'Start over' }).click();
  }
});

test('keeps photos and stickers when the layout changes, and undo restores what came off', async ({ page }) => {
  await layoutButton(page, '4-photo strip').click();
  await page.locator('#photo-files').setInputFiles([png('#ff0000'), png('#00ff00'), png('#0000ff'), png('#ffff00')]);
  await expect(page.locator('#shot-total')).toHaveText('4 / 4 photos');
  await page.getByRole('button', { name: 'Add heart sticker' }).click();
  await page.getByRole('button', { name: 'Add star sticker' }).click();

  await layoutButton(page, '2 × 2 grid').click();
  await expect(page.locator('#shot-total')).toHaveText('4 / 4 photos');
  expect(await stripPixel(page, 250, 280)).toEqual([255, 0, 0, 255]);
  expect(await stripPixel(page, 740, 280)).toEqual([0, 255, 0, 255]);
  expect(await stripPixel(page, 250, 800)).toEqual([0, 0, 255, 255]);
  expect(await stripPixel(page, 740, 800)).toEqual([255, 255, 0, 255]);
  await expect(page.locator('.strip-sticker')).toHaveCount(2);

  await layoutButton(page, '9:16 story').click();
  await expect(page.locator('#shot-total')).toHaveText('2 / 2 photos');
  await expect(note(page)).toContainText('2 came off. Undo brings them back.');
  await expect(page.locator('.strip-sticker')).toHaveCount(2);
  const inside = await page.evaluate(() => {
    const sheet = document.getElementById('strip-canvas').getBoundingClientRect();
    return Array.from(document.querySelectorAll('.strip-sticker')).every(element => {
      const box = element.getBoundingClientRect();
      return box.left >= sheet.left - 1 && box.right <= sheet.right + 1 && box.top >= sheet.top - 1 && box.bottom <= sheet.bottom + 1;
    });
  });
  expect(inside).toBe(true);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#shot-total')).toHaveText('4 / 4 photos');
  await expect(layoutButton(page, '2 × 2 grid')).toHaveAttribute('aria-pressed', 'true');
  expect(await stripPixel(page, 740, 800)).toEqual([255, 255, 0, 255]);
});

test('takes as many photos as the layout holds and remembers the layout', async ({ page }) => {
  await layoutButton(page, '9:16 story').click();
  await page.getByRole('button', { name: 'Start camera' }).click();
  await page.getByRole('button', { name: 'Take 2 photos' }).click();
  await expect(layoutButton(page, 'Single polaroid')).toBeDisabled();
  await expect(page.locator('#shot-total')).toHaveText('2 / 2 photos', { timeout: 15_000 });
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(note(page)).toHaveText('Picked up where you left off.');
  await expect(layoutButton(page, '9:16 story')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#shot-total')).toHaveText('2 / 2 photos');

  await layoutButton(page, 'Single polaroid').click();
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.getByRole('button', { name: 'Take 1 photo', exact: true })).toBeVisible();
});

test('prints each layout at its own size', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => { window.printed = (window.printed ?? 0) + 1; }; });
  await page.goto('/');
  for (const [name, width, height] of [['2 × 2 grid', '4in', '5in'], ['3-photo strip', '2in', '4.5in']]) {
    await layoutButton(page, name).click();
    await loadDemo(page);
    await page.getByRole('button', { name: 'Print' }).click();
    await expect.poll(() => page.evaluate(() => window.printed ?? 0)).toBeGreaterThan(0);
    await page.emulateMedia({ media: 'print' });
    const box = await page.locator('#print-image').evaluate(image => {
      const style = getComputedStyle(image);
      return [style.width, style.height];
    });
    expect(box).toEqual([`${parseFloat(width) * 96}px`, `${parseFloat(height) * 96}px`]);
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => { window.printed = 0; });
  }
});

test('fits every layout on a 375px and a 320px screen', async ({ page }) => {
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    for (const name of ['4-photo strip', '2 × 2 grid', 'Single polaroid', '9:16 story']) {
      await layoutButton(page, name).click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${name} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});
