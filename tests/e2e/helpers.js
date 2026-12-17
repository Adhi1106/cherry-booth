import { createCanvas } from '@napi-rs/canvas';
import { expect } from '@playwright/test';

export function png(color = '#3366cc', width = 900, height = 700) {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  context.fillStyle = color;
  context.fillRect(0, 0, width, height);
  return { name: `${color.slice(1)}.png`, mimeType: 'image/png', buffer: canvas.toBuffer('image/png') };
}

// Fails the test on any uncaught page error or console error.
export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

export async function loadDemo(page) {
  await page.getByRole('button', { name: 'Try demo' }).click();
  await expect(page.locator('#shot-total')).toHaveText(/^(\d+) \/ \1 photos$/);
}

// On a phone the booth shows one step at a time; on a wide screen there is nothing to switch.
export async function goStep(page, name) {
  const step = page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name });
  if (await step.isVisible()) await step.click();
}

export const openFilters = page => page.getByRole('tab', { name: 'Filters' }).click();
export const openAnimation = page => page.locator('#motion-more > summary').click();

// The colour of one preview-canvas pixel, given in sheet units.
export function stripPixel(page, x, y) {
  return page.evaluate(([px, py]) => {
    const canvas = document.getElementById('strip-canvas');
    return Array.from(canvas.getContext('2d').getImageData(px, py, 1, 1).data);
  }, [x, y]);
}

export const note = page => page.locator('#strip-note');
export const message = page => page.locator('#strip-message');
