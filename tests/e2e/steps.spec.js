import { expect, test } from '@playwright/test';
import { loadDemo, message, watchErrors } from './helpers.js';

const steps = page => page.getByRole('navigation', { name: 'Steps' });
const current = page => steps(page).locator('[aria-current="step"]');

test('a phone walks through three steps, one on screen at a time', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/');
  await expect(current(page)).toHaveText(/Style/);
  await expect(page.getByRole('heading', { name: 'Your look' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start camera' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Save strip' })).toBeHidden();
  // The first step fits on one screen: no hunting for the next thing to do.
  await expect(page.getByRole('button', { name: 'Next: take photos' })).toBeInViewport();

  await page.getByRole('button', { name: 'Next: take photos' }).click();
  await expect(current(page)).toHaveText(/Photos/);
  await expect(message(page)).toHaveText('Step 2 of 3: Photos.');
  await expect(page.getByRole('heading', { name: 'The booth' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Start camera' })).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'Your look' })).toBeHidden();
  // Extras are folded away until asked for.
  await expect(page.getByRole('button', { name: 'Shutter sound' })).toBeHidden();
  await page.getByText('Pose ideas and sound').click();
  await expect(page.getByRole('button', { name: 'Shutter sound' })).toBeVisible();

  // Photos landing moves on to decorating by itself.
  await loadDemo(page);
  await expect(current(page)).toHaveText(/Decorate/);
  await expect(page.getByRole('button', { name: 'Save strip' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Stickers' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Start camera' })).toBeHidden();
  for (const tab of ['Stickers', 'Text', 'Draw', 'Filters', 'Paper', 'Photos']) {
    await expect(page.getByRole('tab', { name: tab })).toBeVisible();
  }

  // A retake shows the camera, then comes back to the strip.
  await page.getByRole('tab', { name: 'Photos' }).click();
  await page.getByRole('button', { name: 'Photo 2', exact: true }).click();
  await page.getByRole('button', { name: 'Retake' }).click();
  await expect(current(page)).toHaveText(/Photos/);
  await expect(page.locator('#viewfinder')).toBeInViewport();
  await expect(message(page)).toHaveText('Photo 2 replaced.', { timeout: 15_000 });
  await expect(current(page)).toHaveText(/Decorate/);

  // Any step can be reached directly, and a saved session reopens on the strip.
  await steps(page).getByRole('button', { name: 'Style' }).click();
  await expect(page.getByRole('heading', { name: 'Your look' })).toBeVisible();
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(current(page)).toHaveText(/Decorate/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('a wide screen shows everything at once', async ({ page }) => {
  await page.goto('/');
  await expect(steps(page)).toBeHidden();
  for (const name of ['Your look', 'The booth', 'Your strip']) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Shutter sound' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next: take photos' })).toBeHidden();
});

test('the guide is three short steps with details folded away', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'How to use' }).click();
  const guide = page.getByRole('dialog');
  await expect(guide.locator('.help-steps > li')).toHaveCount(3);
  await expect(guide.getByText('Press Undo')).toBeHidden();
  await guide.getByText('Fixing things').click();
  await expect(guide.getByText('Press Undo')).toBeVisible();
});
