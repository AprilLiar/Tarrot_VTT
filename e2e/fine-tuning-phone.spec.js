import { test, expect } from '@playwright/test';

// Every window a test opens is closed after it: a GM window left open keeps its music player running and upsets later tests (the music
// test failed after these, its GM panel closed by the leftover screen).
test.afterEach(async ({ browser }) => {
  for (const c of browser.contexts()) await c.close();
});

// Spell Fine Tuning on a phone: a long row of runes scrolls inside its box (the page never grows sideways), and the GM can hide the
// values under the runes and the Imbalance from the players (the rules still use them).
test('a long rune row stays inside a phone screen, and the GM hides the Fine Tuning values', async ({ browser }) => {
  const name = `FT-${Math.random().toString(36).slice(2, 7)}`;
  const gm = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'PC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();

  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  await p.getByTestId('view-arcane').click();
  await p.getByTestId('arcane-tab-magic').click();
  await p.getByTestId('magic-editor').click();
  await p.getByTestId('rune-category-spell_stones').click();
  await p.getByTestId('rune-pick-stone_libra').dispatchEvent('click');
  await p.getByTestId('rune-category-elements_essences').click();
  for (let i = 0; i < 30; i++) await p.getByTestId('rune-pick-fire').dispatchEvent('click');
  await expect(p.getByTestId('rune-count')).toHaveText('31 / 99');
  expect(await p.evaluate(() => globalThis.document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(p.getByTestId('rune-value').first()).toBeVisible();
  await expect(p.getByTestId('balance-meter')).toBeVisible();
  await expect(p.getByTestId('spell-balance')).toBeVisible();

  // The GM hides the values: the player keeps the runes, loses the numbers.
  await gm.getByTestId('nav-arcane').click();
  await gm.getByTestId('lock-mode').click();
  await gm.getByTestId('arcane-tab-magic').click();
  await gm.getByTestId('lock-tile-fine_tuning_values').click();
  await expect(gm.getByTestId('lock-tile-fine_tuning_values')).toHaveAttribute('data-locked', 'true');
  await expect(p.getByTestId('rune-value')).toHaveCount(0);
  await expect(p.getByTestId('balance-meter')).toHaveCount(0);
  await expect(p.getByTestId('spell-balance')).toHaveCount(0);
  await expect(p.getByTestId('rune')).toHaveCount(31);

  // Shown again.
  await gm.getByTestId('lock-tile-fine_tuning_values').click();
  await expect(p.getByTestId('balance-meter')).toBeVisible();
});
