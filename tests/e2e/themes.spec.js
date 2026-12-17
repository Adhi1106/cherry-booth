import { expect, test } from '@playwright/test';
import { loadDemo, note, stripPixel, watchErrors } from './helpers.js';

const themeButton = (page, name) => page.locator('#theme-options').getByRole('button', { name, exact: true });
const themeFonts = page => page.evaluate(() =>
  performance.getEntriesByType('resource').map(entry => entry.name).filter(name => name.includes('/fonts/themes/')));

let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
  await page.goto('/');
});
test.afterEach(() => expect(errors).toEqual([]));

test('shows a rendered thumbnail for each of the twelve looks', async ({ page }) => {
  const buttons = page.locator('#theme-options button');
  await expect(buttons).toHaveCount(12);
  await expect(themeButton(page, 'Cherry')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => {
    const signatures = Array.from(document.querySelectorAll('#theme-options canvas')).map(canvas => {
      const context = canvas.getContext('2d');
      return [[3, 3], [60, 40], [60, 250]].map(([x, y]) => context.getImageData(x, y, 1, 1).data.join()).join('|');
    });
    return new Set(signatures).size;
  })).toBe(12);
});

test('applies a look before any photo, fetches its font only then, and undoes in one step', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  expect(await themeFonts(page)).toEqual([]);
  const vanilla = await stripPixel(page, 300, 5);

  await themeButton(page, 'Vaporwave').click();
  await expect(themeButton(page, 'Vaporwave')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('tab', { name: 'Filters' }).click();
  await expect(page.getByRole('button', { name: 'Lavender' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#filter-strength')).toHaveValue('70');
  await page.getByRole('tab', { name: 'Stickers' }).click();
  await expect(page.locator('#sticker-groups [aria-pressed="true"]')).toHaveText('Vaporwave');
  await expect(page.getByRole('button', { name: 'Add palm tree sticker' })).toBeVisible();
  await page.getByRole('tab', { name: 'Paper' }).click();
  await expect(page.locator('#caption-font')).toHaveValue('orbitron');
  await expect(page.locator('#frame-style')).toHaveValue('vaporwave');
  await expect(page.getByRole('button', { name: 'Sunset' })).toHaveAttribute('aria-pressed', 'true');
  expect(await stripPixel(page, 300, 5)).not.toEqual(vanilla);
  await expect.poll(() => themeFonts(page)).toEqual([expect.stringMatching(/orbitron\.woff2$/)]);
  expect(await page.evaluate(() => document.fonts.check('700 20px "Booth Orbitron"'))).toBe(true);

  // Any single part can still be changed.
  await page.locator('#caption-font').selectOption('caveat');
  await page.getByRole('button', { name: 'Mint' }).click();
  await expect(page.locator('#frame-style')).toHaveValue('vaporwave');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#caption-font')).toHaveValue('orbitron');

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(themeButton(page, 'Cherry')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#caption-font')).toHaveValue('pixelify');
  await expect(page.locator('#frame-style')).toHaveValue('cherry');
  await expect(page.locator('#filters button').first()).toHaveAttribute('aria-pressed', 'true');
  expect(await stripPixel(page, 300, 5)).toEqual(vanilla);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('keeps the look through capture, autosave and the gallery', async ({ page }) => {
  await themeButton(page, 'Grunge').click();
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.locator('#live-photo')).toBeVisible();
  await page.getByRole('button', { name: 'Turn off camera' }).click();
  await loadDemo(page);
  await page.getByRole('button', { name: 'Add skull sticker' }).click();
  const [r, g, b] = await stripPixel(page, 300, 200);
  expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(6);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save strip' }).click();
  await download;
  await expect(note(page)).toHaveText('Saved. A copy is in My strips.');
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(note(page)).toHaveText('Picked up where you left off.');
  await expect(themeButton(page, 'Grunge')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.strip-sticker')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Paper' }).click();
  await expect(page.locator('#caption-font')).toHaveValue('permanent-marker');

  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(themeButton(page, 'Cherry')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'My strips' }).click();
  await page.locator('#gallery-grid li').getByRole('button', { name: 'Edit' }).click();
  await expect(themeButton(page, 'Grunge')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#frame-style')).toHaveValue('grunge');
});

test('every look fits small screens in light and dark', async ({ page }) => {
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 740 });
      await themeButton(page, 'Dark academia').click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${scheme} ${width}`).toBeLessThanOrEqual(0);
      await themeButton(page, 'Winter sparkle').scrollIntoViewIfNeeded();
      await expect(themeButton(page, 'Winter sparkle')).toBeInViewport();
    }
  }
});
