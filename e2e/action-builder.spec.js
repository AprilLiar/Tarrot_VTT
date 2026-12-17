import { test, expect } from '@playwright/test';

// Every window a test opens is closed after it: a GM window left open keeps its music player running and upsets later tests (the music
// test failed after these, its GM panel closed by the leftover screen).
test.afterEach(async ({ browser }) => {
  for (const c of browser.contexts()) await c.close();
});

const uid = () => Math.random().toString(36).slice(2, 7);

async function createPc(gm, name) {
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'PC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
}

// The Action Builder on a phone: Actions open first, picking one folds them and opens the Enhancements; costs as icons; a repeatable
// Enhancement gets a counter; the bar sums it up and saves it as a preset.
test('Action Builder on a phone: pick an Action and Enhancements, see the costs, save a preset', async ({ browser }) => {
  const name = `AB-${uid()}`;
  const gm = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);

  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  // On the sheet the Attack Presets have the button.
  await p.getByTestId('open-builder').click();
  const b = p.getByTestId('action-builder');
  await expect(b).toBeVisible();
  await expect(p.getByTestId('builder-actions')).toHaveAttribute('data-open', 'true');
  await expect(p.getByTestId('builder-enhancements')).toHaveAttribute('data-open', 'false');
  await expect(p.getByTestId('builder-go')).toBeDisabled();
  await expect(p.getByTestId('builder-blocked')).toHaveText('Choose an Action.');
  await expect(p.getByTestId('builder-total')).toHaveCount(0);

  const unarmed = p.getByTestId('builder-action').filter({ hasText: 'Unarmed Attack' });
  await expect(unarmed).toHaveAttribute('data-group', 'weapon');
  await expect(unarmed.locator('[data-cost="ap"]')).toHaveText('1');
  await expect(p.getByTestId('builder-chosen')).toHaveCount(0);
  await unarmed.getByRole('button').first().click();
  // The bar names the main Action chosen.
  await expect(p.getByTestId('builder-chosen')).toHaveText('Unarmed Attack');
  await expect(p.getByTestId('builder-actions')).toHaveAttribute('data-open', 'false');
  await expect(p.getByTestId('builder-enhancements')).toHaveAttribute('data-open', 'true');

  const power = p.getByTestId('builder-enhancement').filter({ hasText: 'Power Attack' });
  await power.getByRole('button').first().click();
  await expect(power).toHaveAttribute('data-selected', 'true');
  await power.getByTestId('builder-plus').click();
  await expect(power.getByTestId('builder-count')).toHaveText('2');
  await expect(p.getByTestId('builder-total').locator('[data-cost="ap"]')).toHaveText('3');
  await expect(p.getByTestId('builder-roll')).toContainText('3 AP');
  // What each card does, and the damage of a regular hit in the bar (its type's colour and icon).
  await expect(power.getByTestId('builder-detail')).toHaveText('Damage +1');
  await expect(p.getByTestId('builder-damage')).toHaveAttribute('data-kind', 'bludgeoning');
  await expect(p.getByTestId('builder-damage')).toContainText('2');
  await power.getByTestId('builder-more').click();
  await expect(power.getByTestId('builder-more-text')).toContainText('Adds 1 damage');
  // No target (or no Battle map): it cannot be made, but it can be saved.
  await expect(p.getByTestId('builder-go')).toBeDisabled();
  await p.getByTestId('builder-save').click();
  await expect(p.getByTestId('builder-save')).toHaveAttribute('data-saved', 'true');
  await p.getByTestId('builder-close').click();
  await expect(p.getByTestId('preset').filter({ hasText: 'Power Attack x2' })).toBeVisible();

  // The phone sheet's frame: the Sheet | Arcane bar stays pinned under the top bar, and the rail's spine hangs from its bottom edge.
  const bar = p.getByTestId('sheet-tabs-bar');
  await p.mouse.wheel(0, 1500);
  await expect.poll(async () => Math.round((await bar.boundingBox()).y)).toBe(56);
  const spineTop = async () => Math.round((await p.getByTestId('sheet-spine').boundingBox()).y);
  await expect.poll(spineTop).toBe(Math.round((await bar.boundingBox()).y + (await bar.boundingBox()).height));
  // The sheet's columns keep clear of the spine.
  const cols = await p.getByTestId('sheet-columns').locator(':scope > div').first().boundingBox();
  const spine = await p.getByTestId('sheet-spine').boundingBox();
  expect(cols.x + cols.width).toBeLessThanOrEqual(spine.x);

  // Improvised Action and the builder in the player's Arcane tab.
  await p.getByTestId('view-arcane').click();
  // The footer on a phone: the buttons in one row that fits (Chat as its icon), the attack's name and roll as one line under them.
  const options = await p.getByTestId('arcane-options').boundingBox();
  const line = await p.getByTestId('arcane-modifier').boundingBox();
  expect(line.y).toBeGreaterThan(options.y + options.height - 1);
  expect(line.height).toBeLessThan(22);
  const chat = await p.getByTestId('chat-toggle').boundingBox();
  expect(chat.x + chat.width).toBeLessThanOrEqual(390);
  await expect(p.getByTestId('spontaneous-open')).toBeVisible();
  await p.getByTestId('builder-open').click();
  await expect(p.getByTestId('action-builder')).toBeVisible();
  await p.getByTestId('builder-close').click();
});

test('on a computer the builder splits 2 : 3 and the sheet has Combat Masteries in the middle column', async ({ browser }) => {
  const name = `AB-${uid()}`;
  const gm = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);
  await gm.getByTestId('roster-search').fill(name);
  await gm.getByTestId('character-row').first().click();
  const cols = gm.getByTestId('sheet-columns').locator(':scope > div');
  await expect(cols.nth(1).getByRole('heading', { name: 'Combat Masteries' })).toBeVisible();
  await expect(cols.nth(1).getByRole('heading', { name: 'Resistances' })).toBeVisible();
  await expect(cols.nth(0).getByRole('heading', { name: 'Combat Masteries' })).toHaveCount(0);
  await gm.getByTestId('open-builder').click();
  const a = await gm.getByTestId('builder-actions').boundingBox();
  const e = await gm.getByTestId('builder-enhancements').boundingBox();
  expect(e.x).toBeGreaterThan(a.x + a.width - 1);
  expect(e.width / a.width).toBeGreaterThan(1.3);
  expect(e.width / a.width).toBeLessThan(1.7);
  await gm.getByTestId('builder-close').click();
});
