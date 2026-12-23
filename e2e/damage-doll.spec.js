/* global document */
import { test, expect } from '@playwright/test';
import { addPicturesOnSheet, art, placeTokenAt } from './helpers.js';

// The damage figure (see the README): whoever loses HP shows their body beside their token or stage figure for about 3 seconds.
const uid = () => Math.random().toString(36).slice(2, 8);
const desktop = (browser) => browser.newContext({ viewport: { width: 1280, height: 800 } });

async function open(context, role) {
  const page = await context.newPage();
  await page.goto('/');
  await page.getByTestId(role).click();
  return page;
}
async function setHp(gm, name, value) {
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('roster-search').fill(name);
  await gm.getByTestId('character-row').filter({ hasText: name }).click();
  for (const [id, v] of value) {
    await gm.getByTestId(id).fill(String(v));
    await gm.getByTestId(id).press('Enter');
    await expect(gm.getByTestId(id)).toHaveValue(String(v));
  }
}

test('losing HP shows the damage figure in Scene and Battle modes; Animations Off keeps the number on the token', async ({ browser }) => {
  const name = `Doll-${uid()}`;
  const gm = await open(await desktop(browser), 'pick-gm');
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await setHp(gm, name, [['hp-max', 40], ['hp-current', 40]]);

  // A scene with the character on the stage and on the battle map.
  await gm.getByTestId('nav-scene').click();
  await gm.getByTestId('open-scenes').click();
  await gm.getByTestId('new-scene').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByTestId('scene-file').setInputFiles(await art(gm, '#223344'));
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  const scene = gm.getByTestId('scene-row').filter({ hasText: name });
  await scene.getByRole('button').first().click();
  await scene.getByTestId('activate-scene').click();
  await gm.getByTestId('scenes-drawer').getByRole('button', { name: 'Close' }).click();
  await gm.getByTestId('mode-battle').click();
  await gm.getByTestId('set-battle-map').click();
  await gm.getByTestId('battle-file').setInputFiles(await art(gm, 'map'));
  await gm.getByRole('button', { name: 'Upload' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await addPicturesOnSheet(gm, name, [await art(gm)]);
  await gm.getByTestId('open-cast').click();
  await gm.getByPlaceholder('Search').fill(name);
  const cast = gm.getByTestId('cast-row').filter({ has: gm.locator(`text="${name}"`) });
  await placeTokenAt(gm, cast);
  await gm.getByTestId('mode-scene').click();
  await gm.getByTestId('open-cast').click();
  await gm.getByPlaceholder('Search').fill(name);
  await cast.getByTestId('summon-cast').click();
  await gm.getByTestId('summon-pick').first().click();
  await expect(cast.getByTestId('cast-where')).toBeVisible();
  await gm.getByTestId('cast-drawer').getByRole('button', { name: 'Close' }).click();

  const tv = await open(await desktop(browser), 'pick-display');
  const offCtx = await desktop(browser);
  await offCtx.addInitScript(() => localStorage.setItem('tarrot.motion', JSON.stringify('off')));
  const off = await open(offCtx, 'pick-display');
  const doll = tv.getByTestId('damage-doll');

  // Scene mode: beside the figure on the stage, on a part of the body, with no damage type; gone after about 3 seconds.
  await expect(tv.getByTestId('stage-figure').getByTestId('figure-hit')).toBeAttached();
  await setHp(gm, name, [['hp-current', 34]]);
  await expect(doll).toHaveAttribute('data-hits', /^(head|chest|left_hand|right_hand|left_leg|right_leg):none:regular:6$/);
  // Something is really drawn on it.
  await expect.poll(() => tv.evaluate(() => {
    const c = document.querySelector('[data-testid="damage-dolls"] canvas');
    return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v > 200);
  })).toBe(true);
  await expect(doll).toHaveCount(0, { timeout: 8000 });
  await expect(off.getByTestId('damage-doll')).toHaveCount(0);

  // Battle mode: the figure has the number, so the token shows none. Two losses close together share one figure.
  await gm.getByTestId('nav-scene').click();
  await gm.getByTestId('mode-battle').click();
  await expect(tv.getByTestId('battle-token')).toBeVisible();
  await expect(off.getByTestId('battle-token')).toBeVisible();
  await setHp(gm, name, [['hp-current', 31]]);
  await expect(off.getByTestId('fx-hp')).toHaveAttribute('data-loss', '3');
  await expect(doll).toHaveAttribute('data-hits', /:3$/);
  await expect(tv.getByTestId('fx-hp')).toHaveCount(0);
  await gm.getByTestId('hp-current').fill('29');
  await gm.getByTestId('hp-current').press('Enter');
  await expect(doll).toHaveCount(1);
  await expect(doll).toHaveAttribute('data-hits', /:3 .*:2$/);
  await expect(doll).toHaveCount(0, { timeout: 9000 });
  await expect(off.getByTestId('damage-doll')).toHaveCount(0);
});
