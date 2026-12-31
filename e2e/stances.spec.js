/* global getComputedStyle */
import { test, expect } from '@playwright/test';

const uid = () => Math.random().toString(36).slice(2, 8);

async function createPc(gm, name) {
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'PC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
}

test('Stances: the GM edits the tree and the table, teaches a Stance; the player sees Known greyed out and uses a Learned one', async ({ browser }) => {
  const name = `Monk-${uid()}`;
  const variation = `Charge-${uid()}`;
  const gmCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const gm = await gmCtx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);

  // The GM's general Arcane tab: twelve signs, the base Stance with the default +1 per band table.
  await gm.getByTestId('nav-arcane').click();
  await gm.getByTestId('arcane-tab-stances').click();
  await expect(gm.locator('[data-testid^="stance-sign-"]')).toHaveCount(12);
  await gm.getByTestId('stance-sign-aries').click();
  await expect(gm.getByTestId('stance-name')).toHaveText('Aries');
  await expect(gm.getByTestId('band-row')).toHaveCount(6);
  await expect(gm.getByTestId('band-effect').first()).toContainText('Roll +1');
  await expect(gm.getByTestId('band-effect').last()).toContainText('Roll +6');

  // Teach the base Stance to the player, and make the band 10-14 continue the one below ("-": one merged cell).
  // The editor is a wide dialog in steps: Basics, Who knows it, Cost, Bands (one band at a time).
  await gm.getByTestId('stance-edit').click();
  await gm.getByTestId('stance-step-knows').click();
  await gm.getByTestId('stance-learned-check').and(gm.locator(`[data-name="${name}"]`)).check();
  await gm.getByTestId('stance-step-bands').click();
  await gm.getByTestId('band-chip').nth(1).click();
  await gm.getByTestId('band-edit').getByTestId('band-same').check();
  await gm.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(gm.getByTestId('band-effect').first()).toHaveAttribute('data-span', '2');
  await expect(gm.getByTestId('band-effect')).toHaveCount(5);

  // A variation hanging from the base: known to characters, but not learned.
  const before = await gm.getByTestId('stance-node').count();
  await gm.getByTestId('stance-add').click();
  await gm.getByTestId('stance-edit-name').fill(variation);
  await gm.getByTestId('stance-step-knows').click();
  await gm.getByTestId('stance-known').check();
  await gm.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(gm.getByTestId('stance-node')).toHaveCount(before + 1);
  await expect(gm.getByTestId('stance-name')).toHaveText(variation);

  // The vibe text of the sign can be rewritten.
  await gm.getByTestId('stance-vibe-edit').click();
  await gm.getByTestId('stance-vibe-text').fill('Run at it.');
  await gm.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(gm.getByTestId('stance-vibe')).toHaveText('Run at it.');

  // The player: the learned base Stance is in full colour and can be used; the known variation is greyed out.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  await p.getByTestId('view-arcane').click();
  await p.getByTestId('arcane-tab-stances').click();
  await expect(p.locator('[data-testid^="stance-sign-"]')).toHaveCount(12);
  await p.getByTestId('stance-sign-aries').click();
  await p.getByTestId('stance-sign-aries').click();
  await expect(p.getByTestId('stance-vibe')).toHaveText('Run at it.');
  await expect(p.getByTestId('stance-node').and(p.locator('[data-name="Aries"]'))).toHaveAttribute('data-dim', 'false');
  await expect(p.getByTestId('stance-node').and(p.locator(`[data-name="${variation}"]`))).toHaveAttribute('data-dim', 'true');
  await p.getByTestId('stance-node').and(p.locator(`[data-name="${variation}"]`)).click();
  await expect(p.getByTestId('stance-state')).toHaveText('Known, not learned');
  await expect(p.getByTestId('stance-use')).toHaveCount(0);
  await expect(p.getByTestId('stance-edit')).toHaveCount(0); // players never edit
  await p.getByTestId('stance-node').and(p.locator('[data-name="Aries"]')).click();
  await p.getByTestId('stance-use').click();
  await expect(p.getByTestId('arcane-chosen')).toContainText('Stance: Aries');

  // Another sign the player has not learned: its base is known, so it is listed, but it cannot be used.
  await p.getByTestId('stance-back').click();
  await p.getByTestId('stance-sign-leo').click();
  await p.getByTestId('stance-sign-leo').click();
  await expect(p.getByTestId('stance-state')).toHaveText('Known, not learned');
  await expect(p.getByTestId('stance-use')).toHaveCount(0);

  await ctx.close();
  await gmCtx.close();
});

test('the Stances: a zodiac wheel on a PC and on a phone, with the opposite signs in red; the sheet has three columns', async ({ browser }) => {
  const name = `Wide-${uid()}`;
  const gmCtx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const gm = await gmCtx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);
  await gm.getByTestId('character-row').filter({ hasText: name }).click();

  // Three columns on a PC.
  const cols = await gm.getByTestId('sheet-columns').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(cols).toBe(3);

  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('arcane-tab-stances').click();
  await expect(gm.locator('[data-testid^="stance-sign-"]')).toHaveCount(12);
  // On a PC the signs stand around the zodiac wheel in its order: Aries at the top, Cancer at the right, Libra at the bottom,
  // Capricorn at the left.
  await expect(gm.locator('[data-testid^="stance-sign-"]').first()).toHaveAttribute('data-testid', 'stance-sign-aries');
  const at = (sign) => gm.getByTestId(`stance-sign-${sign}`).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const [aries, cancer, libra, capricorn] = [await at('aries'), await at('cancer'), await at('libra'), await at('capricorn')];
  expect(aries.y).toBeLessThan(cancer.y);
  expect(libra.y).toBeGreaterThan(cancer.y);
  expect(cancer.x).toBeGreaterThan(aries.x);
  expect(capricorn.x).toBeLessThan(aries.x);
  expect(Math.abs(aries.x - libra.x)).toBeLessThan(3);

  // The sign opposite to the one under the mouse is strong red, the two beside it light red.
  const across = (page, sign) => page.getByTestId(`stance-sign-${sign}`);
  await across(gm, 'leo').hover();
  await expect(across(gm, 'aquarius')).toHaveAttribute('data-across', 'strong');
  await expect(across(gm, 'capricorn')).toHaveAttribute('data-across', 'near');
  await expect(across(gm, 'pisces')).toHaveAttribute('data-across', 'near');
  await expect(gm.locator('[data-across]')).toHaveCount(3);
  await expect(gm.locator('[data-own]')).toHaveCount(0); // no sign of its own yet

  // On a phone it is the same wheel, inside the screen: the first tap shows a sign, a second tap on it opens it.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  // The player picks the character's own sign: a crest beside the name, and on the wheel it is marked while no other sign is shown.
  await p.getByTestId('zodiac-crest').tap();
  await p.getByTestId('zodiac-choice-scorpio').tap();
  await expect(p.getByTestId('zodiac-crest')).toContainText('Scorpio');
  await p.getByTestId('view-arcane').click();
  await p.getByTestId('arcane-tab-stances').click();
  await expect(p.locator('[data-testid^="stance-sign-"]')).toHaveCount(12);
  expect(await p.evaluate(() => globalThis.document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(across(p, 'scorpio')).toHaveAttribute('data-own', 'true');
  await expect(p.getByTestId('zodiac-own')).toBeVisible();
  await expect(p.locator('[data-across]')).toHaveCount(0);
  await across(p, 'aries').tap();
  await expect(p.locator('[data-own]')).toHaveCount(0);
  await expect(p.getByTestId('zodiac-again')).toBeVisible();
  await expect(across(p, 'libra')).toHaveAttribute('data-across', 'strong');
  await across(p, 'leo').tap(); // another sign: only shown
  await expect(across(p, 'aquarius')).toHaveAttribute('data-across', 'strong');
  await expect(p.getByTestId('stance-tree')).toHaveCount(0);
  await across(p, 'leo').tap();
  await expect(p.getByTestId('stance-tree')).toBeVisible();
  await ctx.close();
  await gmCtx.close();
});

test('an action Stance: the GM makes it one in the editor, and a player who learned it uses it on its own', async ({ browser }) => {
  const name = `Roarer-${Math.random().toString(36).slice(2, 8)}`;
  const gmCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const gm = await gmCtx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'PC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await gm.getByTestId('nav-arcane').click();
  await gm.getByTestId('arcane-tab-stances').click();
  await gm.getByTestId('stance-sign-leo').click();
  await gm.getByTestId('stance-edit').click();
  await gm.getByTestId('stance-kind-action').click();
  await gm.getByTestId('stance-step-knows').click();
  await gm.getByTestId('stance-learned-check').and(gm.locator(`[data-name="${name}"]`)).check();
  await gm.getByTestId('stance-step-bands').click();
  // Every field stays: the attack numbers wait for the next attack this turn.
  await expect(gm.getByTestId('band-edit').getByText('For the next attack this turn')).toBeVisible();
  await expect(gm.getByTestId('band-edit').getByText('Statuses on the user')).toBeVisible();
  // An Effect made right in the band with the full Effect editor, lasting for one attack against the user.
  await gm.getByTestId('band-effect-new').click();
  await gm.getByTestId('effect-name').fill('Guard');
  await gm.getByTestId('effect-once').check();
  await gm.getByRole('dialog', { name: 'New Effect' }).getByRole('button', { name: 'Add', exact: true }).click();
  await expect(gm.getByRole('dialog', { name: 'Edit Stance' })).toBeVisible(); // the Stance editor stays open
  await expect(gm.getByTestId('band-effect-item')).toContainText('Applies Once');
  await gm.getByTestId('band-effect-to-self').click(); // on the user
  await expect(gm.getByTestId('band-effect-to-self')).toHaveAttribute('aria-selected', 'true');
  await gm.getByRole('dialog', { name: 'Edit Stance' }).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(gm.getByTestId('band-effect').first()).toContainText('Guard (on the user)');
  await expect(gm.getByTestId('stance-kind')).toHaveAttribute('data-kind', 'action');

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  await p.getByTestId('view-arcane').click();
  await p.getByTestId('arcane-tab-stances').click();
  await p.getByTestId('stance-sign-leo').click();
  await p.getByTestId('stance-sign-leo').click();
  await expect(p.getByTestId('stance-use')).toHaveCount(0); // not for an attack
  await p.getByTestId('stance-act').click();
  await gm.getByTestId('chat-toggle').click();
  await expect(gm.getByTestId('chat-panel')).toContainText(`${name} uses Leo.`);
  await ctx.close();
  await gmCtx.close();
});

test('the Stance Cost has costs on the attack itself (hidden for an action Stance), and the editor does not shrink between steps', async ({ browser }) => {
  const gmCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const gm = await gmCtx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await gm.getByTestId('nav-arcane').click();
  await gm.getByTestId('arcane-tab-stances').click();
  await gm.getByTestId('stance-sign-gemini').click();
  await gm.getByTestId('stance-edit').click();
  const dialog = gm.getByRole('dialog');
  await gm.getByTestId('stance-step-bands').click();
  const tall = (await dialog.boundingBox()).height;
  // Fewer things on the Basics step: the window keeps its size.
  await gm.getByTestId('stance-step-basics').click();
  expect((await dialog.boundingBox()).height).toBeGreaterThanOrEqual(tall - 1);

  // An Effect made in a band is put on the user or the targets, chosen before it is made and changeable after.
  await gm.getByTestId('stance-step-bands').click();
  await gm.getByTestId('band-effect-new-to-self').click();
  await gm.getByTestId('band-effect-new').click();
  await gm.getByTestId('effect-name').fill('Brace');
  await gm.getByRole('dialog', { name: 'New Effect' }).getByRole('button', { name: 'Add', exact: true }).click();
  await expect(gm.getByTestId('band-effect-item').getByTestId('band-effect-to-self')).toHaveAttribute('aria-selected', 'true');
  await gm.getByTestId('band-effect-item').getByTestId('band-effect-to-target').click();
  await expect(gm.getByTestId('band-effect-item').getByTestId('band-effect-to-target')).toHaveAttribute('aria-selected', 'true');
  await gm.getByTestId('band-effect-item').getByRole('button', { name: 'Remove' }).click();

  await gm.getByTestId('stance-step-cost').click();
  await gm.getByTestId('cost-roll').fill('2');
  await gm.getByTestId('cost-disadvantage').fill('1');
  await expect(gm.getByTestId('cost-effects')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(gm.getByTestId('stance-cost')).toContainText('Attack roll -2');
  await expect(gm.getByTestId('stance-cost')).toContainText('Disadvantage 1');

  // An action Stance has no attack to weigh on: those costs are not offered, and saving drops them.
  await gm.getByTestId('stance-edit').click();
  await gm.getByTestId('stance-kind-action').click();
  await gm.getByTestId('stance-step-cost').click();
  await expect(gm.getByTestId('cost-roll')).toHaveCount(0);
  await expect(gm.getByTestId('cost-effects')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(gm.getByTestId('stance-cost')).toHaveCount(0);

  // Back to an attack Stance with no cost, as it started.
  await gm.getByTestId('stance-edit').click();
  await gm.getByTestId('stance-kind-attack').click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await gmCtx.close();
});
