import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openFilters, png, stripPixel, watchErrors } from './helpers.js';

const setRange = (page, id, value) => page.locator(`#${id}`).fill(String(value));
const noWebgl = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    return /webgl/.test(type) ? null : original.call(this, type, ...rest);
  };
};

// Sets up three flat photos and a look with every effect except grain (whose noise is
// allowed to differ between GPUs), then samples the preview.
async function gradedSamples(page) {
  await page.goto('/');
  await page.locator('#photo-files').setInputFiles([png('#c08060'), png('#6080c0'), png('#808080')]);
  await expect(page.locator('#shot-total')).toHaveText('3 / 3 photos');
  await openFilters(page);
  await page.getByRole('button', { name: 'Sepia', exact: true }).click();
  await setRange(page, 'filter-strength', 60);
  await setRange(page, 'effect-vignette', 70);
  await setRange(page, 'effect-leak', 50);
  await setRange(page, 'effect-soft', 40);
  await expect(page.locator('#effect-soft-value')).toHaveText('40%');
  const points = [[300, 209], [40, 40], [560, 380], [300, 600], [45, 430], [300, 990], [560, 1160]];
  const samples = [];
  for (const [x, y] of points) samples.push(await stripPixel(page, x, y));
  return samples;
}

test('grades with WebGL and matches the CPU fallback', async ({ browser }) => {
  const results = {};
  for (const mode of ['webgl', 'cpu']) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = watchErrors(page);
    if (mode === 'cpu') await page.addInitScript(noWebgl);
    results[mode] = await gradedSamples(page);
    await expect(page.locator('html')).toHaveAttribute('data-renderer', mode);
    expect(errors).toEqual([]);
    await context.close();
  }
  results.webgl.forEach((sample, index) => {
    sample.forEach((value, channel) => {
      expect(Math.abs(value - results.cpu[index][channel]), `point ${index} channel ${channel}: ${sample} vs ${results.cpu[index]}`).toBeLessThanOrEqual(10);
    });
  });
  // The look did something: the first photo is no longer its flat colour.
  expect(results.webgl[0]).not.toEqual([0xc0, 0x80, 0x60, 255]);
});

test('shows each effect live in the camera preview, undoes it, and exports what the preview shows', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.locator('#camera-state-text')).toHaveText('Camera on');
  await expect(page.locator('#live-photo')).toBeHidden();
  await openFilters(page);
  const corner = () => page.evaluate(() => {
    const canvas = document.getElementById('live-photo');
    return Array.from(canvas.getContext('2d').getImageData(3, 3, 1, 1).data);
  });
  await setRange(page, 'effect-vignette', 100);
  await expect(page.locator('#live-photo')).toBeVisible();
  await expect.poll(async () => (await corner())[1]).toBeLessThan(70);
  await expect(page.locator('html')).toHaveAttribute('data-renderer', 'webgl');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#effect-vignette')).toHaveValue('0');
  await expect(page.locator('#live-photo')).toBeHidden();
  await page.getByRole('button', { name: 'Turn off camera' }).click();

  await page.locator('#photo-files').setInputFiles([png('#b0b0b0'), png('#b0b0b0'), png('#b0b0b0')]);
  await setRange(page, 'effect-vignette', 80);
  await setRange(page, 'effect-leak', 60);
  await setRange(page, 'effect-grain', 40);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save strip' }).click();
  const bytes = Array.from(readFileSync(await (await download).path()));
  // Average a small patch of the 2x export and compare it with the same spot in the preview.
  const points = [[60, 60], [300, 209], [540, 370], [60, 450], [300, 990]];
  const exported = await page.evaluate(async ([data, spots]) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const preview = document.getElementById('strip-canvas').getContext('2d');
    const mean = (source, x, y, size) => {
      const { data: pixels } = source.getImageData(x, y, size, size);
      const sum = [0, 0, 0];
      for (let index = 0; index < pixels.length; index += 4) for (let c = 0; c < 3; c += 1) sum[c] += pixels[index + c];
      return sum.map(value => value / (pixels.length / 4));
    };
    return spots.map(([x, y]) => [mean(context, x * 2 - 8, y * 2 - 8, 16), mean(preview, x - 4, y - 4, 8)]);
  }, [bytes, points]);
  for (const [fromExport, fromPreview] of exported) {
    fromExport.forEach((value, channel) => expect(Math.abs(value - fromPreview[channel])).toBeLessThan(4));
  }
  expect(errors).toEqual([]);
});

test('keeps effects through a reload and applies them with a look', async ({ page }) => {
  await page.goto('/');
  await page.locator('#theme-options').getByRole('button', { name: 'Film', exact: true }).click();
  await openFilters(page);
  await expect(page.locator('#effect-grain')).toHaveValue('55');
  await expect(page.locator('#effect-vignette')).toHaveValue('40');
  await expect(page.locator('#effect-leak')).toHaveValue('35');
  await setRange(page, 'effect-soft', 25);
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.locator('#effect-grain')).toHaveValue('55');
  await expect(page.locator('#effect-soft')).toHaveValue('25');
  await expect(page.locator('#effect-soft-value')).toHaveText('25%');
});
