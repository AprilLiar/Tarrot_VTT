import { test, expect } from '@playwright/test';

const uid = () => Math.random().toString(36).slice(2, 8);
const phone = (browser) => browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function createPc(gm, name) {
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'PC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
}

async function setNumber(page, testId, value) {
  const field = page.getByTestId(testId);
  await field.fill(String(value));
  await field.press('Enter');
  await expect(field).toHaveValue(String(value));
}

const stone = (page, sign, n = 0) => page.getByTestId('scheme-stone').and(page.locator(`[data-sign="${sign}"]`)).nth(n);
// Two taps on different stones draw an arrow; the pause keeps a tap on the same stone from counting as a double tap.
const arrow = async (page, from, to) => {
  await page.waitForTimeout(450);
  await from.click();
  await to.click();
};

test('Magic: stones, a scheme with an arrow table and a note, drafts, crafting, the spell item, and learning it', async ({ browser }) => {
  const name = `Mage-${uid()}`;
  const gmCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const gm = await gmCtx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);

  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  // AP are cubes filled from the left; the arrows change the amount.
  await expect(p.getByTestId('ap-current')).toHaveAttribute('data-current', '4');
  await expect(p.getByTestId('ap-current').getByTestId('ap-cube')).toHaveCount(4);
  await p.getByTestId('ap-down').click();
  await p.getByTestId('ap-down').click();
  await expect(p.locator('[data-testid="ap-current"] [data-testid="ap-cube"][data-filled="true"]')).toHaveCount(2);
  await expect(p.locator('[data-testid="ap-current"] [data-testid="ap-cube"][data-filled="false"]')).toHaveCount(2);
  await p.getByTestId('ap-up').click();
  // Tapping a cube fills the AP up to it, including it (the arrows are the way to 0).
  await p.getByTestId('ap-current').getByTestId('ap-cube-set').nth(0).click();
  await expect(p.getByTestId('ap-current')).toHaveAttribute('data-current', '1');
  await p.getByTestId('ap-current').getByTestId('ap-cube-set').nth(3).click();
  await expect(p.getByTestId('ap-current')).toHaveAttribute('data-current', '4');
  await p.getByTestId('ap-down').click();
  await expect(p.getByTestId('ap-current')).toHaveAttribute('data-current', '3');

  // Movement, Size and Experience Modifier have small icons before their labels.
  await expect(p.getByTestId('icon-movement')).toHaveCount(1);
  await expect(p.getByTestId('icon-size')).toHaveCount(1);
  await expect(p.getByTestId('icon-experience')).toHaveCount(1);

  // The Defences have faint drawings behind them, and the stats and skills are tinted by their stats.
  await expect(p.getByTestId('icon-shield')).toHaveCount(1);
  await expect(p.getByTestId('icon-brain')).toHaveCount(1);
  await expect(p.getByTestId('stat-strength')).toHaveCSS('background-color', 'rgba(239, 68, 68, 0.2)');
  await expect(p.getByTestId('stat-luck')).toHaveCSS('background-color', 'rgba(234, 179, 8, 0.2)');
  await expect(p.getByTestId('skill-stamina')).toHaveCSS('background-color', 'rgba(239, 68, 68, 0.2)');
  // A skill that takes the better of two stats has a gradient from one colour to the other.
  await expect(p.getByTestId('skill-body_movement')).toHaveCSS('background-image', /linear-gradient\(90deg, rgba\(239, 68, 68, 0.2\), rgba\(34, 197, 94, 0.2\)\)/);

  await p.getByTestId('view-arcane').click();
  // The Arcane view uses the whole width, and the Chat button is the last button of its footer.
  const box = await p.getByTestId('arcane').boundingBox();
  expect(box.width).toBeGreaterThan(390 - 40);
  await expect(p.getByTestId('arcane-footer').getByTestId('chat-toggle')).toBeVisible();
  await p.getByTestId('arcane-tab-magic').click();

  // The stones the character owns.
  await p.getByTestId('magic-stones').click();
  await setNumber(p, 'stone-count-virgo', 2);
  await setNumber(p, 'stone-count-libra', 1);
  await setNumber(p, 'stone-count-taurus', 1);
  await setNumber(p, 'stone-count-aries', 1);

  // A legal scheme: two Virgo Bases meet in Libra, Taurus changes it, Aries lets it go.
  await p.getByTestId('magic-editor').click();
  await p.getByTestId('spell-name').fill('Fire Bolt');
  await expect(p.getByTestId('palette-virgo').locator('xpath=..')).toContainText('x2');
  for (const sign of ['virgo', 'virgo', 'libra', 'taurus', 'aries']) await p.getByTestId(`palette-${sign}`).click();
  await expect(p.getByTestId('scheme-stone')).toHaveCount(5);
  await expect(p.getByTestId('scheme-status')).toHaveAttribute('data-legal', 'false');
  await expect(p.getByTestId('scheme-status')).toContainText('needs exactly one arrow leaving it');
  await arrow(p, stone(p, 'virgo', 0), stone(p, 'libra'));
  await arrow(p, stone(p, 'virgo', 1), stone(p, 'libra'));
  await arrow(p, stone(p, 'libra'), stone(p, 'taurus'));
  await arrow(p, stone(p, 'taurus'), stone(p, 'aries'));
  await expect(p.getByTestId('scheme-arrow')).toHaveCount(4);
  await expect(p.getByTestId('scheme-status')).toHaveAttribute('data-legal', 'true');

  // A note: double tap, type, and the stone glows with a badge.
  await p.waitForTimeout(450);
  await stone(p, 'virgo', 0).dblclick();
  await p.getByTestId('stone-note-text').fill('Physical fire');
  await p.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(stone(p, 'virgo', 0)).toHaveAttribute('data-note', 'true');
  await expect(p.getByTestId('stone-note')).toContainText('Physical fire');
  // The shown note closes on any click on anything.
  await p.getByTestId('spell-description').click();
  await expect(p.getByTestId('stone-note')).toHaveCount(0);

  // Spell Fine Tuning is typed: open a category, tap runes to append them to the chain.
  await expect(p.getByTestId('rune')).toHaveCount(0);
  await p.getByTestId('rune-category-logic').click();
  await expect(p.getByTestId('rune-list').getByTestId(/rune-pick-/)).toHaveCount(12); // with [ and ]
  await p.getByTestId('rune-pick-if').click();
  await p.getByTestId('rune-pick-then').click();
  await p.getByTestId('rune-pick-if').click();
  await p.getByTestId('rune-category-elements_essences').click();
  await expect(p.getByTestId('rune-list').getByTestId(/rune-pick-/)).toHaveCount(11);
  await p.getByTestId('rune-pick-fire').click();
  await p.getByTestId('rune-category-spell_stones').click();
  await p.getByTestId('rune-pick-stone_aries').click();
  const chain = p.getByTestId('runes').getByTestId('rune');
  await expect(chain).toHaveCount(5);
  expect(await chain.evaluateAll((els) => els.map((e) => e.dataset.rune))).toEqual(['if', 'then', 'if', 'fire', 'stone_aries']);
  await expect(p.getByTestId('rune-count')).toHaveText('5 / 99');
  // Backspace removes the last rune; a tapped rune can be removed; Clear asks first.
  await p.getByTestId('rune-backspace').click();
  await expect(chain).toHaveCount(4);
  await chain.nth(1).click();
  await p.getByTestId('rune-remove').click();
  expect(await chain.evaluateAll((els) => els.map((e) => e.dataset.rune))).toEqual(['if', 'if', 'fire']);
  await p.getByTestId('rune-clear').click();
  await p.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(chain).toHaveCount(3);
  await p.getByTestId('rune-clear').click();
  await p.getByRole('dialog').getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(chain).toHaveCount(0);
  // Fine Tuning balance: the row must name a Spell Stone; Logic and Modifier runes are tinted, and every rune shows what it adds.
  await p.getByTestId('rune-category-elements_essences').click();
  await p.getByTestId('rune-pick-fire').click();
  await expect(p.getByTestId('balance-meter')).toHaveAttribute('data-ok', 'false');
  await expect(p.getByTestId('balance-meter')).toHaveText('A row of runes must name a Spell Stone.');
  await p.getByTestId('rune-category-logic').click();
  await p.getByTestId('rune-pick-and').click();
  await expect(p.getByTestId('balance-meter')).toHaveText('And needs something after it.');
  await expect(chain.nth(1)).toHaveAttribute('data-kind', 'logic');
  await p.getByTestId('rune-category-spell_stones').click();
  await p.getByTestId('rune-pick-stone_aries').click();
  await expect(p.getByTestId('balance-meter')).toHaveAttribute('data-imbalance', '4'); // Fire 2 And Aries 2
  await expect(chain.getByTestId('rune-value')).toHaveText(['+2', '+4', '+2']);
  await expect(p.getByTestId('spell-balance')).toContainText('Spell Imbalance: 4');
  await expect(p.getByTestId('spell-balance')).toContainText('Learned Spell: +1 Blood Oxidization per cast.');

  await p.getByTestId('spell-save').click();

  // An illegal draft is still saved, and marked.
  await p.getByTestId('spell-new').click();
  await p.getByTestId('spell-name').fill('Broken');
  await p.getByTestId('palette-virgo').click();
  await p.getByTestId('spell-save').click();
  await p.getByTestId('magic-drafts').click();
  await expect(p.getByTestId('draft')).toHaveCount(2);
  await expect(p.getByTestId('draft').filter({ hasText: 'Broken' }).getByTestId('draft-illegal')).toBeVisible();
  await expect(p.getByTestId('draft').filter({ hasText: 'Fire Bolt' }).getByTestId('draft-illegal')).toHaveCount(0);
  await expect(p.getByTestId('draft').filter({ hasText: 'Fire Bolt' }).getByTestId('draft-runes').getByTestId('rune')).toHaveCount(3);
  // The stones that have a note show it on the draft's card too, without opening the editor.
  const fireDraft = p.getByTestId('draft').filter({ hasText: 'Fire Bolt' });
  await expect(fireDraft.getByTestId('stone-note-badge')).toHaveCount(1);
  await fireDraft.locator('[data-testid="scheme-stone"][data-note="true"]').click();
  await expect(fireDraft.getByTestId('stone-note')).toContainText('Physical fire');
  await p.getByTestId('draft-search').click();
  await expect(p.getByTestId('stone-note')).toHaveCount(0);

  // Filters: by name, and by the stones used.
  await p.getByTestId('draft-search').fill('fire');
  await expect(p.getByTestId('draft')).toHaveCount(1);
  await p.getByTestId('draft-search').fill('');
  await p.getByTestId('filter-libra').click();
  await expect(p.getByTestId('draft')).toHaveCount(1);
  await p.getByTestId('filter-libra').click();

  // Crafting an illegal scheme is not offered; the legal one shows the stones it needs, then is crafted.
  await p.getByTestId('draft').filter({ hasText: 'Broken' }).getByTestId('draft-craft').click();
  await expect(p.getByRole('dialog').getByRole('button', { name: 'Craft', exact: true })).toBeDisabled();
  await p.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await p.getByTestId('draft').filter({ hasText: 'Fire Bolt' }).getByTestId('draft-craft').click();
  await expect(p.getByTestId('craft-need').filter({ hasText: 'Virgo' })).toContainText('needs 2, you have 2');
  await expect(p.getByRole('dialog')).toContainText('Physical fire');
  await p.getByRole('dialog').getByRole('button', { name: 'Craft', exact: true }).click();

  // The finished spell has 5 uses (Taurus); the stones are spent; a Magic roll is in the chat.
  const spell = p.getByTestId('spell').filter({ hasText: 'Fire Bolt' });
  await expect(spell).toContainText('Uses 5/5');
  await expect(spell).toContainText('Stabilization 10');
  // The chain is featured under the description of the finished spell.
  await expect(spell.getByTestId('spell-runes').getByTestId('rune')).toHaveCount(3);
  await p.getByTestId('magic-stones').click();
  await expect(p.getByTestId('stone-count-virgo')).toHaveValue('0');

  // Using it as a weapon puts it in the footer, with the Magic modifier.
  await p.getByTestId('magic-spells').click();
  await spell.getByTestId('spell-use').click();
  await expect(p.getByTestId('arcane-chosen')).toContainText('Fire Bolt');

  // The crafted spell carries its maker's signature and is also an Inventory item with a blue glow.
  await expect(spell.getByTestId('spell-signature')).toHaveText(`Made by ${name}`);
  await p.getByTestId('view-sheet').click();
  const item = p.locator('[data-testid="item"][data-spell="true"]').filter({ hasText: 'Fire Bolt' });
  await expect(item).toContainText('5/5');
  await expect(item.getByTestId('item-name')).toHaveClass(/spell-glow/);
  // Opening it shows the spell: Circles, uses, signature, effect, runes, and its tree of stones in a small window.
  await item.getByTestId('item-name').click();
  const info = item.getByTestId('spell-item-info');
  await expect(info.getByTestId('spell-item-circles')).toHaveText('Circle 1');
  await expect(info.getByTestId('spell-item-signature')).toHaveText(`Made by ${name}`);
  await expect(info.getByTestId('spell-item-runes').getByTestId('rune')).toHaveCount(3);
  await info.getByTestId('spell-item-tree').click();
  await expect(p.getByTestId('spell-tree').getByTestId('scheme-stone').first()).toBeVisible();
  await p.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(p.getByTestId('spell-tree')).toHaveCount(0);
  await p.getByTestId('view-arcane').click();
  await p.getByTestId('arcane-tab-magic').click();
  await p.getByTestId('magic-spells').click();

  // The GM hides the signature: the player sees "Unknown author" but, as its maker, can still learn it.
  await gm.getByTestId('character-row').filter({ hasText: name }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('arcane-tab-magic').click();
  await gm.getByTestId('magic-spells').click();
  await gm.getByTestId('spell').filter({ hasText: 'Fire Bolt' }).getByTestId('spell-edit').click();
  await gm.getByTestId('spell-hide-author').check();
  await gm.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(spell.getByTestId('spell-signature')).toHaveText('Unknown author');
  await expect(gm.getByTestId('spell').filter({ hasText: 'Fire Bolt' }).getByTestId('spell-signature')).toContainText(`Made by ${name}`);

  // Learning it at full uses: it moves to Learned Spells with its tattoo Coverage, and the item is gone.
  await spell.getByTestId('spell-learn').click();
  await p.getByRole('dialog').getByRole('button', { name: 'Learn', exact: true }).click();
  await p.getByTestId('magic-learned').click();
  const learned = p.getByTestId('spell').filter({ hasText: 'Fire Bolt' });
  await expect(learned.getByTestId('spell-coverage')).toBeVisible();
  const coverage = Number(await learned.getByTestId('spell-coverage').getAttribute('data-coverage'));
  expect(Math.abs(coverage - 10)).toBeGreaterThanOrEqual(1);
  expect(Math.abs(coverage - 10)).toBeLessThanOrEqual(5);
  await expect(learned).toContainText('Blood Oxidization +2 per cast'); // 1 Circle + 1 for Imbalance 4
  await expect(p.getByTestId('coverage-total')).toHaveAttribute('data-coverage', String(coverage));
  await p.getByTestId('view-sheet').click();
  await expect(p.locator('[data-testid="item"][data-spell="true"]')).toHaveCount(0);

  await ctx.close();
  await gmCtx.close();
});

test('the GM types the Fine Tuning of a granted spell: a Spell Stone in every Circle, and its Imbalance shows on the spell', async ({ browser }) => {
  const name = `Gifted-${uid()}`;
  const gmCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const gm = await gmCtx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);
  await gm.getByTestId('character-row').filter({ hasText: name }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('arcane-tab-magic').click();
  await gm.getByTestId('magic-spells').click();
  await gm.getByTestId('spell-grant').click();
  const dialog = gm.getByRole('dialog');
  await dialog.getByTestId('spell-edit-name').fill('Gift');
  const grantBtn = dialog.getByRole('button', { name: 'Grant', exact: true });
  await expect(grantBtn).toBeEnabled(); // Fine Tuning is optional
  await dialog.getByTestId('grant-circles').selectOption('2');
  await dialog.getByTestId('rune-category-spell_stones').click();
  await dialog.getByTestId('rune-pick-stone_aries').click(); // Circle 1: +2
  await dialog.getByTestId('grant-circle').nth(1).click();
  await dialog.getByTestId('rune-category-elements_essences').click();
  await dialog.getByTestId('rune-pick-fire').click();
  await expect(dialog.getByTestId('grant-balance')).toHaveAttribute('data-ok', 'false'); // a row with runes must name a Stone
  await expect(grantBtn).toBeDisabled();
  await dialog.getByTestId('rune-backspace').click();
  await dialog.getByTestId('rune-category-spell_stones').click();
  await dialog.getByTestId('rune-pick-stone_taurus').click(); // Circle 2: -2
  await expect(dialog.getByTestId('grant-balance')).toHaveAttribute('data-imbalance', '4');
  await grantBtn.click();
  const spell = gm.getByTestId('spell').filter({ hasText: 'Gift' });
  await expect(spell.getByTestId('spell-imbalance')).toContainText('Imbalance 4');
  await expect(spell.getByTestId('rune-row-view')).toHaveCount(2);
  await gmCtx.close();
});

test('Stone Balancing: the GM pours Ether into the stones from the orb; locked, the player has no orb', async ({ browser }) => {
  const name = `Ether-${uid()}`;
  const gmCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const gm = await gmCtx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);
  await gm.getByTestId('character-row').filter({ hasText: name }).click();
  const openMagic = async (page) => {
    await page.getByTestId('view-arcane').click();
    await page.getByTestId('arcane-tab-magic').click();
  };
  await openMagic(gm);
  for (const sign of ['virgo', 'aries']) await gm.getByTestId(`palette-${sign}`).click();
  await gm.getByTestId('spell-name').fill('Balanced');
  const orb = gm.getByTestId('ether-orb');
  await expect(orb).toHaveAttribute('data-left', '100');
  await expect(gm.getByTestId('ether-lock')).toBeVisible(); // locked for the players, not for the GM
  await expect(gm.getByTestId('stone-share')).toHaveCount(0);

  // Ether Dispersion: the stones glow, holding one pours 20% a second, and nothing else changes meanwhile.
  await orb.click();
  await expect(gm.getByTestId('ether-halo')).toHaveCount(2);
  const virgo = stone(gm, 'virgo');
  const hold = async (target, ms) => {
    await target.scrollIntoViewIfNeeded();
    const b = await target.locator('[data-ring]').boundingBox();
    await gm.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await gm.mouse.down();
    await gm.waitForTimeout(ms);
    await gm.mouse.up();
  };
  await hold(virgo, 1500);
  await expect(virgo).not.toHaveAttribute('data-ether', '0');
  const poured = Number(await virgo.getAttribute('data-ether'));
  expect(poured).toBeGreaterThanOrEqual(25);
  expect(poured).toBeLessThanOrEqual(45);
  await expect(orb).toHaveAttribute('data-left', String(100 - poured));
  await expect(gm.getByTestId('scheme-stone')).toHaveCount(2);

  // The arrows change it by 1%; the rest goes into Aries, and then the orb is empty: nothing more goes in.
  await gm.getByTestId('ether-up').first().click();
  await expect(virgo).toHaveAttribute('data-ether', String(poured + 1));
  await gm.getByTestId('ether-down').first().click();
  await expect(virgo).toHaveAttribute('data-ether', String(poured));
  await hold(stone(gm, 'aries'), 4600);
  await expect(orb).toHaveAttribute('data-left', '0');
  await expect(gm.getByTestId('ether-left')).toHaveText('0% in the orb');
  await gm.getByTestId('ether-up').first().click();
  await expect(virgo).toHaveAttribute('data-ether', String(poured));

  // Out of it the shares stay and the arrows go; the saved draft has them.
  await gm.getByTestId('ether-done').click();
  await expect(gm.getByTestId('ether-up')).toHaveCount(0);
  await expect(gm.getByTestId('ether-status')).toContainText('All Ether is placed.');
  await expect(gm.getByTestId('stone-share').first()).toHaveText(`${poured}%`);
  await gm.getByTestId('spell-save').click();
  await gm.getByTestId('magic-drafts').click();
  await expect(gm.getByTestId('draft').getByTestId('stone-liquid')).toHaveCount(2);

  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  await openMagic(p);
  await expect(p.getByTestId('spell-name')).toBeVisible();
  await expect(p.getByTestId('ether-orb')).toHaveCount(0);
  await p.getByTestId('magic-drafts').click();
  await expect(p.getByTestId('draft')).toHaveCount(1);
  await expect(p.getByTestId('stone-liquid')).toHaveCount(0);
  await ctx.close();
  await gmCtx.close();
});
