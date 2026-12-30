/* global document, window, MutationObserver, requestAnimationFrame, PointerEvent */
import { test, expect } from '@playwright/test';

const uid = () => Math.random().toString(36).slice(2, 8);

async function gmPage(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  await page.getByTestId('pick-gm').click();
  await expect(page.getByTestId('whoami')).toHaveText('Game Master');
  return { context, page };
}

async function createPc(gm, name) {
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'PC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
}

async function playerPage(browser, name) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  await page.getByTestId('pick-pc').filter({ hasText: name }).click();
  await expect(page.getByTestId('sheet-name')).toHaveText(name);
  return { context, page };
}

// On a touch screen a tap opens the roll dialog; confirm it to roll.
async function rollNow(page, testId) {
  await page.getByTestId(testId).click();
  await page.getByTestId('roll-confirm').click();
}

async function setNumber(page, testId, value) {
  const field = page.getByTestId(testId);
  await field.fill(String(value));
  await field.press('Enter');
  await expect(field).toHaveValue(String(value));
}

test('a player edits their sheet and rolls into the chat with a full breakdown', async ({ browser }) => {
  const name = `Roller-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);

  await setNumber(p.page, 'stat-value-dexterity', 3);
  await setNumber(p.page, 'tier-fine_motor_skills', 1);

  // The edit is saved: it survives a reload.
  await p.page.reload();
  await expect(p.page.getByTestId('stat-value-dexterity')).toHaveValue('3');

  await rollNow(p.page, 'roll-skill-fine_motor_skills');
  await expect(p.page.getByTestId('chat-panel')).toBeVisible();
  const card = p.page.getByTestId('roll-card').last();
  await expect(card.getByTestId('roll-title')).toHaveText('Fine Motor Skills (Skill Roll)');
  await expect(card.getByTestId('roll-expression')).toHaveText(
    '1d20 + 3(Dexterity) + 1(Mastery: Fine Motor Skills)',
  );
  // A Mastery can be negative.
  await setNumber(p.page, 'tier-concealment', -4);
  await expect(p.page.getByTestId('skill-concealment')).toContainText('- Mastery 4');

  const total = Number(await card.getByTestId('roll-total').innerText());
  expect(total).toBeGreaterThanOrEqual(5);
  expect(total).toBeLessThanOrEqual(24);

  // Everyone sees the roll: the GM's chat receives it live.
  await gm.page.getByTestId('chat-toggle').click();
  await expect(gm.page.getByTestId('roll-card').last().getByTestId('roll-expression')).toHaveText(
    '1d20 + 3(Dexterity) + 1(Mastery: Fine Motor Skills)',
  );

  await p.context.close();
  await gm.context.close();
});

test('the roll dialog adds advantage levels and a custom modifier', async ({ browser }) => {
  const name = `Adv-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);

  await p.page.getByTestId('roll-attr-strength').click(); // touch: opens the dialog
  await p.page.getByRole('button', { name: 'More levels' }).click();
  await expect(p.page.getByTestId('net-mode')).toContainText('Advantage 1');
  await p.page.getByRole('textbox', { name: 'Custom modifier' }).fill('2');
  await p.page.getByTestId('roll-confirm').click();
  const card = p.page.getByTestId('roll-card').last();
  await expect(card.getByTestId('roll-expression')).toHaveText('1d20 + 0(Strength) + 2(Custom)');
  await expect(card.getByTestId('roll-advantage')).toContainText('Advantage 1 (Manual)');

  await p.context.close();
  await gm.context.close();
});

test('negative numbers are typed directly; anything else is not saved', async ({ browser }) => {
  const name = `Neg-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);

  // Fields that can be negative use the full keyboard (no digit pad without a minus key).
  await expect(p.page.getByTestId('stat-value-luck')).toHaveAttribute('inputmode', 'text');
  await setNumber(p.page, 'stat-value-luck', -2);
  await p.page.reload();
  await expect(p.page.getByTestId('stat-value-luck')).toHaveValue('-2');

  // Non-numbers and out-of-range values revert instead of saving.
  for (const bad of ['abc', '1.5', '--1', '9', '-3', '']) {
    const field = p.page.getByTestId('stat-value-luck');
    await field.fill(bad);
    await field.press('Enter');
    await expect(field).toHaveValue('-2');
  }
  await expect(p.page.getByTestId('stat-value-luck-sign')).toHaveCount(0);

  await p.context.close();
  await gm.context.close();
});

test('the roll dialog previews the exact formula with every bonus source', async ({ browser }) => {
  const name = `Prev-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);

  await setNumber(p.page, 'stat-value-dexterity', 3);
  await setNumber(p.page, 'tier-fine_motor_skills', 1);
  await p.page.getByTestId('roll-skill-fine_motor_skills').click();
  const preview = p.page.getByTestId('preview-expression');
  await expect(preview).toHaveText('1d20 + 3(Dexterity) + 1(Mastery: Fine Motor Skills)');
  // One block only: the formula, with each bonus and where it comes from.
  await expect(p.page.getByTestId('net-mode')).toHaveCount(0);

  // The preview follows the edits.
  await p.page.getByRole('textbox', { name: 'Custom modifier' }).fill('-2');
  await expect(preview).toHaveText('1d20 + 3(Dexterity) + 1(Mastery: Fine Motor Skills) - 2(Custom)');
  await p.page.getByRole('button', { name: 'Fewer levels' }).click();
  await expect(p.page.getByTestId('net-mode')).toContainText('2d20, keep the lowest');
  await expect(p.page.getByTestId('net-mode')).toContainText('Manual');

  // What was previewed is what is rolled.
  await p.page.getByTestId('roll-confirm').click();
  const card = p.page.getByTestId('roll-card').last();
  await expect(card.getByTestId('roll-expression')).toHaveText(
    '1d20 + 3(Dexterity) + 1(Mastery: Fine Motor Skills) - 2(Custom)',
  );

  await p.context.close();
  await gm.context.close();
});

test('Combat Mastery nameplates roll d20 + Mastery + Experience Modifier', async ({ browser }) => {
  const name = `Mast-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);

  await setNumber(p.page, 'mastery-value-magic', 4);
  await setNumber(p.page, 'experience-value', 3);
  await rollNow(p.page, 'roll-mastery-magic');
  const card = p.page.getByTestId('roll-card').last();
  await expect(card.getByTestId('roll-title')).toHaveText('Magic (Combat Mastery Roll)');
  await expect(card.getByTestId('roll-expression')).toHaveText(
    '1d20 + 4(Mastery: Magic) + 3(Experience Modifier)',
  );

  await p.context.close();
  await gm.context.close();
});

test('statuses apply to a roll automatically, and the status list is readable', async ({ browser }) => {
  const name = `Dazed-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);

  await p.page.getByTestId('add-status').click();
  const options = p.page.getByTestId('status-option');
  // Option boxes must not overlap each other (measured once the dialog has finished opening: its scale animation moves them).
  await expect(options.first()).toBeVisible();
  await p.page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))));
  const boxes = [];
  for (let i = 0; i < 4; i++) boxes.push(await options.nth(i).boundingBox());
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].y).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height - 1);
  await p.page.getByPlaceholder('Search').fill('Dazed');
  await options.first().click();
  // The status is set up first: how many stacks, how long it lasts (and, for Repeated, the DC of its Save).
  // The box can be emptied to type another number; meanwhile, and with a number that is not allowed, it cannot be saved.
  const stacks = p.page.getByTestId('status-add-stacks');
  const addIt = p.page.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true });
  await stacks.click();
  await stacks.press('Backspace');
  await expect(stacks).toHaveValue('');
  await expect(addIt).toBeDisabled();
  await stacks.pressSequentially('4');
  await expect(stacks).toHaveValue('4');
  await expect(addIt).toBeEnabled();
  await stacks.fill('150');
  await stacks.blur();
  await expect(stacks).toHaveValue('150');
  await expect(addIt).toBeDisabled();
  await stacks.fill('1');
  await expect(addIt).toBeEnabled();
  await p.page.getByTestId('status-add-duration-repeated').click();
  await expect(p.page.getByTestId('status-add-dc')).toBeVisible();
  await p.page.getByTestId('status-add-duration-minute').click();
  await expect(p.page.getByTestId('status-add-dc')).toHaveCount(0);
  await p.page.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
  await expect(p.page.getByTestId('status-group')).toContainText('1 Minute (5 rounds left)');
  await p.page.getByRole('button', { name: 'Increase Dazed' }).click();
  await expect(p.page.getByTestId('status')).toContainText('Dazed (2)');

  // Dazed (2) means 2 levels of Disadvantage on an Intelligence check, even without touching the options.
  await p.page.getByTestId('roll-attr-intelligence').click();
  await expect(p.page.getByTestId('net-mode')).toContainText('3d20, keep the lowest: Disadvantage 2 (Dazed 2)');
  await p.page.getByTestId('roll-confirm').click();
  const card = p.page.getByTestId('roll-card').last();
  await expect(card.getByTestId('roll-advantage')).toContainText('Disadvantage 2 (Dazed 2)');
  // The die that counts comes first, then the others: "kept | other | other".
  await expect(card.getByTestId('roll-dice')).toHaveText(/^\d+\|\d+\|\d+$/);
  const kept = Number(await card.getByTestId('roll-kept').innerText());
  for (const other of await card.getByTestId('roll-other').allInnerTexts()) expect(kept).toBeLessThanOrEqual(Number(other));
  // A physical roll is untouched.
  await p.page.getByTestId('chat-panel').getByRole('button', { name: 'Close' }).click();
  await rollNow(p.page, 'roll-attr-strength');
  await expect(p.page.getByTestId('roll-card').last().getByTestId('roll-advantage')).toHaveCount(0);

  await p.context.close();
  await gm.context.close();
});

test('an item state shows in a fixed-size tag before the uses', async ({ browser }) => {
  const name = `State-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);

  await p.page.getByTestId('add-item').click();
  await p.page.getByLabel('Name').fill('Sword');
  await p.page.getByRole('button', { name: 'Add', exact: true }).click();
  await p.page.getByTestId('item').getByRole('button').first().click();
  await p.page.getByRole('button', { name: 'Edit', exact: true }).click();
  await p.page.getByPlaceholder('New state').fill('Extremely long state name');
  await p.page.getByRole('button', { name: 'Add', exact: true }).last().click();
  await p.page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(p.page.getByRole('dialog')).toHaveCount(0); // its own drop-downs are gone with it
  await p.page.locator('select:not([data-testid="size-select"])').selectOption('Extremely long state name');

  const tag = p.page.getByTestId('item-state');
  await expect(tag).toBeVisible();
  const box = await tag.boundingBox();
  expect(box.width).toBeGreaterThan(70);
  expect(box.width).toBeLessThan(100);
  expect(box.height).toBeLessThan(50);

  await p.context.close();
  await gm.context.close();
});

test('an item is only sent after the other player accepts', async ({ browser }) => {
  const a = `Giver-${uid()}`;
  const b = `Taker-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, a);
  await createPc(gm.page, b);
  const pa = await playerPage(browser, a);
  const pb = await playerPage(browser, b);

  await pa.page.getByTestId('add-item').click();
  await pa.page.getByLabel('Name').fill('Ruby');
  await pa.page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(pa.page.getByTestId('item')).toContainText('Ruby');

  await pa.page.getByTestId('item').getByRole('button').first().click(); // expand
  await pa.page.getByTestId('send-item').click();
  await pa.page.getByRole('radio', { name: new RegExp(b) }).click();
  await pa.page.getByRole('button', { name: 'Send offer' }).click();

  await expect(pb.page.getByTestId('trade-offer')).toContainText('Ruby');
  await expect(pb.page.getByTestId('item')).toHaveCount(0); // nothing moves before accepting
  // The offer waits through a reload of the page.
  await pb.page.reload();
  await expect(pb.page.getByTestId('trade-offer')).toContainText('Ruby');
  await pb.page.getByTestId('trade-accept').click();

  await expect(pb.page.getByTestId('item')).toContainText('Ruby');
  await expect(pa.page.getByTestId('item')).toHaveCount(0);

  await pa.context.close();
  await pb.context.close();
  await gm.context.close();
});

test('the GM can open any sheet and clear the chat; the player cannot', async ({ browser }) => {
  const name = `Chatty-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);

  await p.page.getByTestId('chat-toggle').click();
  await expect(p.page.getByTestId('chat-clear')).toHaveCount(0);
  await p.page.getByTestId('chat-input').fill('hello table');
  await p.page.getByRole('button', { name: 'Send' }).click();
  await expect(p.page.getByTestId('chat-text').last()).toContainText('hello table');

  await gm.page.getByTestId('chat-toggle').click();
  await expect(gm.page.getByTestId('chat-text').last()).toContainText('hello table');
  await gm.page.getByTestId('chat-clear').click();
  await gm.page.getByTestId('chat-clear-confirm').click();
  await expect(gm.page.getByTestId('chat-text')).toHaveCount(0);
  await expect(p.page.getByTestId('chat-text')).toHaveCount(0);

  // The GM opens the player's sheet from the roster.
  await gm.page.getByTestId('chat-panel').getByRole('button', { name: 'Close' }).click();
  await gm.page.getByTestId('character-row').filter({ hasText: name }).click();
  await expect(gm.page.getByTestId('sheet-name')).toHaveText(name);

  await p.context.close();
  await gm.context.close();
});

test('counters: the GM adds one with Gates, the player fills it, a Gate reached is told in the chat, a secret one only to the GM', async ({ browser }) => {
  const name = `Clock-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);
  // No counters: the player does not see the section at all.
  await expect(p.page.getByTestId('counters')).toHaveCount(0);

  await gm.page.getByTestId('character-row').filter({ hasText: name }).click();
  await gm.page.getByTestId('counter-add').click();
  await gm.page.getByTestId('counter-name').fill('Ritual');
  await gm.page.getByTestId('counter-pips').fill('3');
  await gm.page.getByTestId('gate-add').click();
  await gm.page.getByTestId('gate-name').fill('Candles lit');
  await gm.page.getByTestId('gate-text').fill('The room grows cold.');
  await gm.page.getByTestId('gate-add').click();
  await gm.page.getByTestId('gate-name').nth(1).fill('Ambush');
  await gm.page.getByTestId('gate-secret').nth(1).check();
  await gm.page.getByTestId('counter-save').click();
  await expect(gm.page.getByTestId('counter-pip')).toHaveCount(3);
  await expect(gm.page.locator('[data-testid="counter-pip"][data-gate="secret"]')).toHaveCount(1);

  // The player sees it, without the secret Gate.
  const counter = p.page.getByTestId('counter');
  await expect(counter).toHaveAttribute('data-name', 'Ritual');
  await expect(p.page.getByTestId('counter-gate')).toHaveCount(1);
  await expect(p.page.getByTestId('counter-edit')).toHaveCount(0);
  await p.page.getByTestId('counter-plus').click();
  await expect(counter).toHaveAttribute('data-value', '1');
  await expect(gm.page.getByTestId('counter')).toHaveAttribute('data-value', '1');
  await p.page.getByTestId('chat-toggle').click();
  await expect(p.page.getByTestId('chat-text').last()).toContainText(`${name} reached Candles lit on Ritual: The room grows cold.`);
  // The chat panel covers the lower right of the page: close it before pressing + again.
  await p.page.getByTestId('chat-panel').getByRole('button', { name: 'Close' }).click();
  await p.page.getByTestId('counter-plus').click();
  await expect(counter).toHaveAttribute('data-value', '2');
  await expect(gm.page.getByRole('status').filter({ hasText: 'reached the secret Gate Ambush' })).toBeVisible();
  await p.page.getByTestId('chat-toggle').click();
  await expect(p.page.getByTestId('chat-text').filter({ hasText: 'Ambush' })).toHaveCount(0);

  await p.context.close();
  await gm.context.close();
});

test('vitals: Rest Points under HP with a rest menu, and Blood Oxidization with Let blood', async ({ browser }) => {
  const name = `Rester-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);
  await setNumber(p.page, 'stat-value-strength', 3);
  await setNumber(p.page, 'hp-max', 10);
  await setNumber(p.page, 'hp-current', 8);
  const rest = p.page.getByTestId('rest-block');
  await expect(rest).toHaveAttribute('data-max', '3');
  await setNumber(p.page, 'rest-current', 3);

  // A Long Rest spends 2 RP for 2 HP, then gives 1 back.
  await p.page.getByTestId('rest-open').click();
  await p.page.getByTestId('rest-kind-long').click();
  await expect(p.page.getByTestId('rest-spend-value')).toHaveText('2');
  await p.page.getByRole('dialog').getByRole('button', { name: 'Rest', exact: true }).click();
  await expect(p.page.getByTestId('hp-current')).toHaveValue('10');
  await expect(rest).toHaveAttribute('data-current', '2');

  // Blood Oxidization: no button at 0; with 2 Ox the character is Slowed; letting blood takes 3 HP for 1 Ox.
  const ox = p.page.getByTestId('ox-block');
  await expect(ox).toHaveAttribute('data-limit', '3');
  await expect(p.page.getByTestId('ox-bleed')).toHaveCount(0);
  await p.page.getByTestId('add-status').click();
  await p.page.getByPlaceholder('Search').fill('Blood');
  await p.page.getByTestId('status-option').filter({ hasText: 'Blood Oxidization' }).click();
  await p.page.getByTestId('status-add-stacks').fill('2');
  await p.page.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
  await expect(ox).toHaveAttribute('data-ox', '2');
  await expect(p.page.getByTestId('ox-effect')).toHaveText('Slowed; Disadvantage 1 on Checks and Attacks.');
  await p.page.getByTestId('ox-bleed').click();
  await expect(ox).toHaveAttribute('data-ox', '1');
  await expect(p.page.getByTestId('hp-current')).toHaveValue('7');
  await p.context.close();
  await gm.context.close();
});

test('the full sheet has a pop-out button on the portrait: the GM pops out any character into a window of its own', async ({ browser }) => {
  const name = `Popped-${Date.now().toString(36)}`;
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const gm = await ctx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'NPC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await gm.getByTestId('character-row').filter({ hasText: name }).click();
  const [win] = await Promise.all([ctx.waitForEvent('page'), gm.getByTestId('sheet-pop-out').click()]);
  await expect(win.getByTestId('popout')).toBeVisible();
  await expect(win.getByTestId('sheet-name')).toHaveText(name);
  expect(new URL(win.url()).pathname).toMatch(/^\/popout\/\d+$/);
  await expect(win.getByText('Back to roster')).toHaveCount(0);
  await expect(win.getByTestId('sheet-pop-out')).toHaveCount(0);
  await ctx.close();
});

test('the section rail: a finger sliding on it moves the oval smoothly without jumps, a second finger is ignored, and the oval stays where it was released', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-gm').click();
  const name = `Railer-${Math.random().toString(36).slice(2, 8)}`;
  await p.getByTestId('new-character').click();
  await p.getByLabel('Name').fill(name);
  await p.getByRole('radio', { name: 'PC', exact: true }).click();
  await p.getByRole('button', { name: 'Create' }).click();
  await p.getByTestId('character-row').filter({ hasText: name }).click();
  await expect(p.getByTestId('section-rail')).toBeVisible();
  let seen = await p.evaluate(async () => {
    const nav = document.querySelector('[data-testid="section-rail"]');
    const oval = document.querySelector('[data-testid="rail-oval"]');
    const tops = [];
    const mo = new MutationObserver(() => tops.push(parseFloat(oval.style.top)));
    const ys = new Set();
    const onScroll = () => ys.add(Math.round(window.scrollY));
    window.addEventListener('scroll', onScroll);
    mo.observe(oval, { attributes: true, attributeFilter: ['style'] });
    const r = nav.getBoundingClientRect();
    const frame = () => new Promise((res) => requestAnimationFrame(() => res()));
    const ev = (type, y) => nav.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: y, isPrimary: true }));
    ev('pointerdown', r.top + 4);
    // A second contact (a resting thumb) at the bottom of the rail is ignored.
    nav.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 8, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.bottom - 4 }));
    for (let y = r.top + 4; y <= r.bottom - 4; y += 6) {
      ev('pointermove', y);
      await frame();
    }
    for (let y = r.bottom - 4; y >= r.top + 4; y -= 6) {
      ev('pointermove', y);
      await frame();
    }
    // Then down again, released on the second to last icon (the page is at its end there).
    const y9 = r.top + 6 + 34 * 9 + 17;
    for (let y = r.top + 4; y <= y9; y += 6) {
      ev('pointermove', y);
      await frame();
    }
    ev('pointermove', y9);
    await frame();
    ev('pointerup', y9);
    for (let k = 0; k < 20; k++) await frame();
    await new Promise((res) => setTimeout(res, 400));
    mo.disconnect();
    window.removeEventListener('scroll', onScroll);
    return { tops, final: nav.dataset.current, stops: ys.size };
  });
  // Down then up: the oval's positions only grow, then only shrink.
  expect(seen.final).toBe('counters');
  // Like a phone's A-Z index: the page jumps from section start to section start (at most one place per section), never in between.
  expect(seen.stops).toBeLessThanOrEqual(11);
  seen = seen.tops;
  const peak = seen.indexOf(Math.max(...seen));
  // The second pass ends at the lowest place after the peak (the third pass then goes down again).
  let end = peak;
  while (end + 1 < seen.length && seen[end + 1] <= seen[end]) end++;
  const jumps = [];
  for (let i = 1; i <= end; i++) {
    const d = seen[i] - seen[i - 1];
    if ((i <= peak && d < -1) || (i > peak && d > 1)) jumps.push([i, seen[i - 1], seen[i]]);
  }
  expect(jumps).toEqual([]);
  await ctx.close();
});

test('deleting a feature asks first', async ({ browser }) => {
  const name = `Careful-${uid()}`;
  const gm = await gmPage(browser);
  await createPc(gm.page, name);
  const p = await playerPage(browser, name);
  await p.page.getByTestId('add-feature').click();
  await p.page.getByLabel('Name', { exact: true }).fill('Brave');
  await p.page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  const feature = p.page.getByTestId('feature');
  await feature.click();
  await p.page.getByRole('button', { name: 'Delete feature' }).click();
  await expect(p.page.getByTestId('confirm-text')).toContainText('Delete Brave?');
  await p.page.getByTestId('confirm-no').click();
  await expect(feature).toHaveCount(1);
  await p.page.getByRole('button', { name: 'Delete feature' }).click();
  await p.page.getByTestId('confirm-yes').click();
  await expect(feature).toHaveCount(0);
  await expect(p.page.getByRole('dialog')).toHaveCount(0);
  await p.context.close();
  await gm.context.close();
});
