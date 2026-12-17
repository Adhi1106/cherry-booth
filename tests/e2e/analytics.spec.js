import { expect, test } from '@playwright/test';
import { loadDemo, openAnimation, watchErrors } from './helpers.js';

test('reports anonymous events only, and nothing at all on a local host', async ({ page }) => {
  const errors = watchErrors(page);
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  // Stands in for Vercel's script, which is only loaded on the deployed site.
  await page.addInitScript(() => {
    window.sent = [];
    window.va = (...args) => window.sent.push(args);
  });
  await page.goto('/');
  await page.getByRole('group', { name: 'Aesthetic' }).getByRole('button', { name: 'Coquette' }).click();
  await page.getByRole('button', { name: '2 × 2 grid' }).click();
  await loadDemo(page);
  await page.getByRole('tab', { name: 'Paper' }).click();
  await page.locator('#caption').fill('my secret caption');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save strip' }).click()]);
  await file.path();

  await page.getByRole('tab', { name: 'Photos' }).click();
  await page.getByRole('button', { name: 'Photo 1', exact: true }).click();
  await page.getByRole('button', { name: 'Retake' }).click();
  await expect(page.locator('#strip-message')).toHaveText('Photo 1 replaced.', { timeout: 15_000 });
  await openAnimation(page);
  await page.getByLabel('Animation').selectOption('gif');
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save animation' }).click()]);

  const sent = await page.evaluate(() => window.sent);
  expect(sent.map(([kind, event]) => [kind, event.name])).toEqual([
    ['event', 'theme_chosen'], ['event', 'layout_chosen'], ['event', 'strip_saved'],
    ['event', 'capture_started'], ['event', 'capture_finished'], ['event', 'animation_exported'],
  ]);
  expect(sent[2][1].data).toEqual({ layout: 'grid4', theme: 'coquette' });
  expect(sent[5][1].data).toEqual({ format: 'gif' });
  expect(JSON.stringify(sent)).not.toContain('secret');
  for (const [, event] of sent) {
    for (const value of Object.values(event.data)) expect(value).toMatch(/^[a-z0-9-]{2,20}$/);
  }

  expect(requests.filter(url => url.includes('/_vercel/'))).toEqual([]);
  expect(await page.locator('#vercel-analytics').count()).toBe(0);
  const outside = requests.filter(url => !url.startsWith('http://127.0.0.1:4173/') && !url.startsWith('blob:') && !url.startsWith('data:'));
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('works the same with no analytics script at all', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  expect(await page.evaluate(() => typeof window.va)).toBe('undefined');
  await loadDemo(page);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save strip' }).click()]);
  expect(file.suggestedFilename()).toBe('cherry-booth-strip.png');
  expect(errors).toEqual([]);
});
