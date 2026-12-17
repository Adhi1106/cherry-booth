import { expect, test } from '@playwright/test';
import { loadDemo, message, note, stripPixel, watchErrors } from './helpers.js';

let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
  await page.goto('/');
});
test.afterEach(() => expect(errors).toEqual([]));

// Converts a point in sheet units to a point on the page, once the layout has stopped moving
// (the fake camera starting up resizes the viewfinder beside the strip).
async function onPage(page, x, y) {
  return page.evaluate(async ([sx, sy]) => {
    const canvas = document.getElementById('strip-canvas');
    const settle = () => new Promise(resolve => setTimeout(resolve, 120));
    let box;
    for (let tries = 0; tries < 40; tries += 1) {
      canvas.scrollIntoView({ block: 'center', behavior: 'instant' });
      const before = canvas.getBoundingClientRect();
      await settle();
      box = canvas.getBoundingClientRect();
      if (before.top === box.top && before.left === box.left && before.width === box.width) break;
    }
    return { x: box.left + sx * box.width / canvas.width, y: box.top + sy * box.height / canvas.height };
  }, [x, y]);
}

const isBlue = ([r, g, b]) => b > 150 && r < 110 && g < 160;

test('places, edits, restyles and moves text', async ({ page }) => {
  await page.getByRole('tab', { name: 'Text' }).click();
  await page.getByRole('button', { name: 'Add text' }).click();
  const words = page.getByLabel('Words');
  await expect(words).toBeFocused();
  await words.fill('best day');
  const handle = page.getByRole('button', { name: 'Text: best day. Use arrow keys to move.' });
  await expect(handle).toBeVisible();

  await page.locator('#text-font').selectOption('caveat');
  await expect.poll(() => page.evaluate(() => document.fonts.check('700 20px "Booth Caveat"'))).toBe(true);
  await page.getByRole('button', { name: 'Blue text' }).click();
  await expect(page.getByRole('button', { name: 'Blue text' })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#text-size').fill('120');
  await page.locator('#text-angle').fill('30');
  await expect(page.locator('#text-angle-value')).toHaveText('30°');
  const turned = await handle.evaluate(element => getComputedStyle(element).transform);
  expect(turned).not.toBe('none');

  const before = await handle.boundingBox();
  await handle.press('ArrowDown');
  await handle.press('ArrowDown');
  await expect.poll(async () => (await handle.boundingBox()).y).toBeGreaterThan(before.y + 3);

  // Tapping a line on the strip opens the Text tab with its words ready to edit.
  await page.getByRole('tab', { name: 'Stickers' }).click();
  await handle.scrollIntoViewIfNeeded();
  await handle.click();
  await expect(page.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true');
  await expect(words).toHaveValue('best day');

  await page.getByRole('button', { name: 'Duplicate selected text' }).click();
  await expect(page.locator('.strip-sticker')).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove selected text' }).click();
  await expect(page.locator('.strip-sticker')).toHaveCount(1);

  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Text: best day. Use arrow keys to move.' })).toBeVisible();
  for (let step = 0; step < 12 && await page.getByRole('button', { name: 'Undo' }).isEnabled(); step += 1) {
    await page.getByRole('button', { name: 'Undo' }).click();
  }
});

test('draws with the pen, erases, and undoes stroke by stroke', async ({ page }) => {
  await loadDemo(page);
  await page.getByRole('tab', { name: 'Draw' }).click();
  await expect(page.locator('#strip-draw')).toBeHidden();
  await page.getByRole('button', { name: 'Pen', exact: true }).click();
  await expect(page.locator('#strip-draw')).toBeVisible();
  await page.getByRole('button', { name: 'Blue pen colour' }).click();
  await page.locator('#pen-width').fill('30');

  const clean = await stripPixel(page, 300, 300);
  for (const y of [300, 700]) {
    const from = await onPage(page, 100, y);
    const to = await onPage(page, 500, y);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, from.y, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
  }
  await expect.poll(async () => isBlue(await stripPixel(page, 300, 300))).toBe(true);
  expect(isBlue(await stripPixel(page, 300, 700))).toBe(true);

  // The eraser takes ink off without touching the photo underneath.
  await page.getByRole('button', { name: 'Eraser' }).click();
  const top = await onPage(page, 300, 240);
  const bottom = await onPage(page, 300, 360);
  await page.mouse.move(top.x, top.y);
  await page.mouse.down();
  await page.mouse.move(bottom.x, bottom.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => stripPixel(page, 300, 300)).toEqual(clean);
  expect(isBlue(await stripPixel(page, 150, 300))).toBe(true);

  const undo = page.getByRole('button', { name: 'Undo' });
  await undo.click();
  expect(isBlue(await stripPixel(page, 300, 300))).toBe(true);
  await undo.click();
  expect(isBlue(await stripPixel(page, 300, 700))).toBe(false);
  expect(isBlue(await stripPixel(page, 300, 300))).toBe(true);
  await undo.click();
  expect(await stripPixel(page, 300, 300)).toEqual(clean);

  // Leaving the Draw tab hands the strip back to stickers and photos.
  await page.getByRole('tab', { name: 'Stickers' }).click();
  await expect(page.locator('#strip-draw')).toBeHidden();
});

test('draws with the keyboard and keeps doodles through save and reload', async ({ page }) => {
  await page.getByRole('tab', { name: 'Draw' }).click();
  await page.getByRole('button', { name: 'Pen', exact: true }).click();
  await page.getByRole('button', { name: 'Blue pen colour' }).click();
  const pad = page.locator('#strip-draw');
  await pad.focus();
  await pad.press('Space');
  await expect(message(page)).toHaveText('Pen down.');
  for (let step = 0; step < 6; step += 1) await pad.press('ArrowRight');
  await pad.press('Space');
  await expect(message(page)).toHaveText('Pen up.');
  await expect.poll(async () => isBlue(await stripPixel(page, 340, 675))).toBe(true);

  await page.waitForTimeout(1200);
  await page.reload();
  await expect.poll(async () => isBlue(await stripPixel(page, 340, 675))).toBe(true);
  await page.getByRole('tab', { name: 'Draw' }).click();
  await page.getByRole('button', { name: 'Clear drawing' }).click();
  expect(isBlue(await stripPixel(page, 340, 675))).toBe(false);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(isBlue(await stripPixel(page, 340, 675))).toBe(true);
  await expect(note(page)).toBeHidden();
});

test('pinches to resize and turn a sticker and to zoom a photo', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const pageErrors = watchErrors(page);
  await page.goto('/');
  await loadDemo(page);
  const client = await context.newCDPSession(page);
  const pinch = async (centre, startGap, endGap, turn = 0) => {
    const at = (gap, angle) => [
      { x: centre.x - Math.cos(angle) * gap / 2, y: centre.y - Math.sin(angle) * gap / 2, id: 1 },
      { x: centre.x + Math.cos(angle) * gap / 2, y: centre.y + Math.sin(angle) * gap / 2, id: 2 },
    ];
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(startGap, 0) });
    for (let step = 1; step <= 5; step += 1) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: at(startGap + (endGap - startGap) * step / 5, turn * step / 5),
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };

  await page.getByRole('button', { name: 'Add heart sticker' }).click();
  await expect(page.locator('#sticker-size')).toHaveValue('100');
  const centre = await onPage(page, 300, 700);
  await pinch(centre, 40, 80, Math.PI / 4);
  await expect.poll(async () => Number(await page.locator('#sticker-size').inputValue())).toBeGreaterThan(180);
  const angle = Number(await page.locator('#sticker-angle').inputValue());
  expect(Math.abs(angle - 45)).toBeLessThan(6);
  await page.getByRole('button', { name: 'Undo' }).click();
  // Undo clears the selection, so pick the sticker again to read its sliders.
  await page.locator('.strip-sticker').focus();
  await page.locator('.strip-sticker').press('Enter');
  await expect(page.locator('#sticker-size')).toHaveValue('100');
  await expect(page.locator('#sticker-angle')).toHaveValue('0');

  await page.getByRole('tab', { name: 'Photos' }).click();
  await page.getByRole('button', { name: 'Photo 2', exact: true }).click();
  await expect(page.locator('#photo-zoom')).toHaveValue('100');
  await pinch(centre, 40, 70);
  await expect.poll(async () => Number(await page.locator('#photo-zoom').inputValue())).toBeGreaterThan(160);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Photo 2', exact: true }).click();
  await expect(page.locator('#photo-zoom')).toHaveValue('100');
  expect(pageErrors).toEqual([]);
  await context.close();
});

test('text and draw tabs fit a 320px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Decorate' }).click();
  for (const tab of ['Text', 'Draw', 'Filters', 'Paper', 'Photos', 'Stickers']) {
    const control = page.getByRole('tab', { name: tab });
    await control.scrollIntoViewIfNeeded();
    await control.click();
    if (tab === 'Text') await page.getByRole('button', { name: 'Add text' }).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, tab).toBeLessThanOrEqual(0);
  }
});
