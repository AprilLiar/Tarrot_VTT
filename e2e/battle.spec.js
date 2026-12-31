/* global document */
import { applyChange, openChange } from './change.js';
import { test, expect } from '@playwright/test';
import { addPicturesOnSheet, beginCombat, placeTokenAt } from './helpers.js';

// On a phone the map tool bar is folded into one button: unfold it first when it is folded.
async function openTools(page) {
  const fold = page.getByTestId('tools-fold');
  if ((await fold.count()) && (await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
}
async function pickTool(page, id) {
  await openTools(page);
  await page.getByTestId(`tool-${id}`).click();
}

const uid = () => Math.random().toString(36).slice(2, 8);

const desktop = (browser) => browser.newContext({ viewport: { width: 1280, height: 800 } });
const phone = (browser) => browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

// Pictures drawn in the browser so the tests need no image files: a 2:1 map and a token face.
async function art(page, kind) {
  const b64 = await page.evaluate((kind) => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (kind === 'map') {
      c.width = 1200;
      c.height = 600;
      ctx.fillStyle = '#3b6b3b';
      ctx.fillRect(0, 0, 1200, 600);
    } else {
      c.width = 200;
      c.height = 200;
      ctx.fillStyle = '#e0a030';
      ctx.beginPath();
      ctx.arc(100, 100, 90, 0, 7);
      ctx.fill();
    }
    return c.toDataURL('image/png').split(',')[1];
  }, kind);
  return { name: `${kind}.png`, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}

async function open(context, role) {
  const page = await context.newPage();
  await page.goto('/');
  await page.getByTestId(role).click();
  return page;
}

async function createCharacter(gm, name, type) {
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: type, exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
}

// Creates a scene with a battle map, makes it active, switches to Battle and sets a 10 x 5 grid.
async function battleScene(gm, name) {
  await gm.getByTestId('nav-scene').click();
  await gm.getByTestId('open-scenes').click();
  await gm.getByTestId('new-scene').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  const row = gm.getByTestId('scene-row').filter({ hasText: name });
  await row.getByRole('button').first().click();
  await row.getByTestId('activate-scene').click();
  await gm.getByTestId('scenes-drawer').getByRole('button', { name: 'Close' }).click();
  await gm.getByTestId('mode-battle').click();
  // With no battle map yet, the empty Battle view has the button to set one.
  await gm.getByTestId('set-battle-map').click();
  await gm.getByTestId('battle-file').setInputFiles(await art(gm, 'map'));
  await gm.getByRole('button', { name: 'Upload' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await expect(gm.getByTestId('battle-map')).toBeVisible();
  await openTools(gm);
  await gm.getByTestId('open-grid').click();
  // The size is in pixels of the picture: a tenth of its width makes a 10 x 5 grid on the 2:1 map.
  const natW = await gm.getByTestId('battle-background').evaluate((img) => img.naturalWidth);
  await gm.getByTestId('grid-cell').fill(String(Math.round(natW / 10)));
  await expect(gm.getByTestId('grid-size')).toContainText('10 x 5 squares');
  await gm.getByTestId('grid-panel').getByRole('button', { name: 'Close' }).click();
}

// Gives a character a picture and puts its token on the map.
async function placeToken(gm, name) {
  await addPicturesOnSheet(gm, name, [await art(gm, 'face')]);
  await gm.getByTestId('open-cast').click();
  await gm.getByPlaceholder('Search').fill(name);
  const row = gm.getByTestId('cast-row').filter({ has: gm.locator(`text="${name}"`) });
  await placeTokenAt(gm, row); // in Battle mode: a tap on the row, then on a square of the map
  await expect(gm.getByTestId('battle-token').filter({ has: gm.getByText(name, { exact: true }) })).toBeVisible();
}

const token = (page, name) => page.getByTestId('battle-token').filter({ has: page.getByText(name, { exact: true }) });

test('the GM sets up a battle map with a grid; the Display and players see tokens on it', async ({ browser }) => {
  const pc = `Aria-${uid()}`;
  const npc = `Ogre-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Field-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);

  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  await expect(tv.getByTestId('battle-map')).toBeVisible();
  await expect(tv.getByTestId('battle-grid')).toBeVisible();
  await expect(token(tv, pc)).toBeVisible();
  await expect(token(tv, npc)).toBeVisible();
  // The Display has no tools drawer of the GM's kind (no grid setup), but has the tools.
  await expect(tv.getByTestId('open-grid')).toHaveCount(0);
  await expect(tv.getByTestId('tool-draw')).toBeVisible();
  await expect(tv.getByTestId('open-cast')).toHaveCount(0);

  // Switching back to Scene mode switches the Display too.
  await gm.getByTestId('mode-scene').click();
  await expect(tv.getByTestId('battle-map')).toHaveCount(0);
  await gm.getByTestId('mode-battle').click();
  await expect(tv.getByTestId('battle-map')).toBeVisible();

  await tvCtx.close();
  await gmCtx.close();
});

test('dragging a token on the Display snaps it to a square for everyone; Hide removes it for the Display', async ({ browser }) => {
  const npc = `Troll-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Bridge-${uid()}`);
  await placeToken(gm, npc);
  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  await expect(token(tv, npc)).toBeVisible();
  await expect(token(tv, npc)).toHaveAttribute('data-col', '0');

  const map = await tv.getByTestId('battle-map').boundingBox();
  const box = await token(tv, npc).boundingBox();
  await tv.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await tv.mouse.down();
  // Column 5, row 2 of a 10 x 5 grid: the middle of that square.
  await tv.mouse.move(map.x + (5.5 / 10) * map.width, map.y + (2.5 / 5) * map.height, { steps: 8 });
  await tv.mouse.up();
  // It landed on a square (not the corner any more) and the GM and the Display agree on which.
  await expect(token(gm, npc)).not.toHaveAttribute('data-col', '0');
  const col = await token(gm, npc).getAttribute('data-col');
  const row = await token(gm, npc).getAttribute('data-row');
  await expect(token(tv, npc)).toHaveAttribute('data-col', col);
  await expect(token(tv, npc)).toHaveAttribute('data-row', row);

  await token(gm, npc).click(); // a click opens the menu (a right click targets)
  await gm.getByTestId('menu-hide').click();
  await expect(token(tv, npc)).toHaveCount(0);
  await expect(token(gm, npc)).toHaveAttribute('data-hidden', 'true');

  await tvCtx.close();
  await gmCtx.close();
});

test('token size follows the character sheet, from 1x1 up to 6x6', async ({ browser }) => {
  const npc = `Giant-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Peak-${uid()}`);
  await placeToken(gm, npc);
  await expect(token(gm, npc)).toHaveAttribute('data-size', '1');

  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  await expect(gm.getByTestId('movement-value')).toHaveValue('5'); // default Movement
  await gm.getByTestId('size-select').selectOption('3');
  await gm.getByTestId('nav-scene').click();
  await expect(token(gm, npc)).toHaveAttribute('data-size', '3');
  const map = await gm.getByTestId('battle-map').boundingBox();
  const box = await token(gm, npc).boundingBox();
  expect(box.width).toBeCloseTo((3 / 10) * map.width, -1);

  await gmCtx.close();
});

test('a token shows its statuses as icons: the first applied that fit, with the stacks as a red number', async ({ browser }) => {
  const npc = `Husk-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Marsh-${uid()}`);
  await placeToken(gm, npc);
  await expect(token(gm, npc).getByTestId('token-status')).toHaveCount(0);

  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  for (const name of ['Bleeding', 'Blinded', 'Prone', 'Hidden', 'Slowed']) {
    await gm.getByTestId('add-status').click();
    await gm.getByPlaceholder('Search').fill(name);
    await gm.getByTestId('status-option').first().click();
    await gm.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
    await expect(gm.getByRole('dialog')).toBeHidden();
  }
  await gm.getByRole('button', { name: 'Increase Bleeding' }).click();
  await gm.getByTestId('nav-scene').click();

  const icons = token(gm, npc).getByTestId('token-status');
  await expect(icons).toHaveCount(5);
  await expect(icons.first()).toHaveAttribute('data-status', 'bleeding'); // first applied, top-left
  await expect(icons.first()).toHaveAttribute('data-stacks', '2');
  await expect(icons.first().getByTestId('token-status-stacks')).toHaveText('2');
  await expect(icons.nth(1).getByTestId('token-status-stacks')).toHaveCount(0); // Blinded does not stack
  const box = await token(gm, npc).boundingBox();
  for (let i = 0; i < 5; i++) {
    const b = await icons.nth(i).boundingBox();
    expect(b.x).toBeGreaterThanOrEqual(box.x - 1);
    expect(b.y).toBeGreaterThanOrEqual(box.y - 1);
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 1);
    expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height + 1);
  }

  // A bigger icon fits fewer: at 50% a 1x1 token holds a 2 x 2 block, the first four applied.
  await gm.evaluate(() => localStorage.setItem('tarrot.statusIconSize', '50'));
  await gm.reload();
  await expect(token(gm, npc).getByTestId('token-status')).toHaveCount(4);
  await expect(token(gm, npc).getByTestId('token-statuses')).toHaveAttribute('data-shown', '4');

  await gmCtx.close();
});

test('the GM\'s token menu shows the conditions; a tap on one takes one stack off, the last one removes it', async ({ browser }) => {
  const npc = `Leech-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Bog-${uid()}`);
  await placeToken(gm, npc);
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  for (const name of ['Bleeding', 'Blinded']) {
    await gm.getByTestId('add-status').click();
    await gm.getByPlaceholder('Search').fill(name);
    await gm.getByTestId('status-option').first().click();
    await gm.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
    await expect(gm.getByRole('dialog')).toBeHidden();
  }
  await gm.getByRole('button', { name: 'Increase Bleeding' }).click();
  await gm.getByTestId('nav-scene').click();

  await token(gm, npc).click(); // a click opens the menu (a right click targets)
  const conditions = gm.getByTestId('token-conditions').getByTestId('condition-remove');
  await expect(conditions).toHaveCount(2);
  const bleeding = conditions.and(gm.locator('[data-status="bleeding"]'));
  await expect(bleeding).toHaveAttribute('data-stacks', '2');
  await bleeding.click();
  await expect(bleeding).toHaveAttribute('data-stacks', '1'); // the menu stays open: several taps in a row
  await expect(token(gm, npc).getByTestId('token-status').first()).toHaveAttribute('data-stacks', '1');
  await bleeding.click();
  await expect(conditions).toHaveCount(1);
  await conditions.click(); // Blinded has no stacks: one tap removes it
  await expect(gm.getByTestId('token-conditions')).toHaveCount(0);
  await expect(token(gm, npc).getByTestId('token-status')).toHaveCount(0);
  await gmCtx.close();
});

test('a phone player moves with the D-pad, sees their Movement, and picks a target', async ({ browser }) => {
  const pc = `Mover-${uid()}`;
  const npc = `Goblin-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Road-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);

  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await expect(p.getByTestId('battle-remote')).toBeVisible();
  await expect(p.getByTestId('battle-map')).toHaveCount(0); // phones never render the map
  await expect(p.getByTestId('remote-bank')).toHaveText('0');

  const col = async () => Number(await token(gm, pc).getAttribute('data-col'));
  const before = await col();
  await p.getByTestId('dpad-E').click();
  await expect.poll(col).toBe(before + 1);
  await p.getByTestId('dpad-W').click();
  await expect.poll(col).toBe(before);
  await p.getByTestId('dpad-SE').click();
  await expect(token(gm, pc)).toHaveAttribute('data-row', /^[1-9]/);

  await expect(p.getByTestId('free-movement')).not.toBeChecked();
  await p.getByTestId('free-movement').check();
  await expect(p.getByTestId('free-movement')).toBeChecked();

  // Targeting: the GM and the Display see who is targeted.
  await p.getByTestId('target-option').filter({ hasText: npc }).click();
  await expect(token(gm, npc)).toHaveAttribute('data-targeted', 'true');
  await p.getByTestId('clear-target').click();
  await expect(token(gm, npc)).toHaveAttribute('data-targeted', 'false');

  await ctx.close();
  await gmCtx.close();
});

test('tools: a static tool bar with options beside it; drawing, eraser, Clean, areas (Arc), Erase, pings and the ruler are shared', async ({ browser }) => {
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await battleScene(gm, `Tools-${uid()}`);
  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  await expect(tv.getByTestId('battle-map')).toBeVisible();
  const map = await tv.getByTestId('battle-map').boundingBox();
  const at = (fx, fy) => [map.x + fx * map.width, map.y + fy * map.height];
  const drag = async (from, to) => {
    await tv.mouse.move(...at(...from));
    await tv.mouse.down();
    await tv.mouse.move(...at(...to), { steps: 8 });
    await tv.mouse.up();
  };

  // The tool bar itself never moves or changes size when a tool is picked; its options open beside it.
  const bar = () => tv.getByTestId('battle-tools').boundingBox();
  const before = await bar();
  await pickTool(tv, 'draw');
  await expect(tv.getByTestId('tool-options')).toBeVisible();
  const during = await bar();
  expect(during).toEqual(before);
  const options = await tv.getByTestId('tool-options').boundingBox();
  expect(options.x).toBeGreaterThanOrEqual(before.x + before.width);
  await pickTool(tv, 'template');
  expect(await bar()).toEqual(before);
  await pickTool(tv, 'ping');
  await expect(tv.getByTestId('tool-options')).toHaveCount(0);
  expect(await bar()).toEqual(before);

  // Draw two lines. The eraser rubs a piece out of the second, which then becomes two drawings.
  await pickTool(tv, 'draw');
  await drag([0.2, 0.3], [0.4, 0.5]);
  await expect(gm.getByTestId('battle-drawing')).toHaveCount(1);
  await drag([0.55, 0.8], [0.95, 0.8]);
  await expect(gm.getByTestId('battle-drawing')).toHaveCount(2);
  await tv.getByTestId('draw-mode-eraser').click();
  await drag([0.75, 0.7], [0.75, 0.9]);
  await expect(gm.getByTestId('battle-drawing')).toHaveCount(3);
  // Clean removes every drawing (the GM's screen shows it too).
  await tv.getByTestId('clear-drawings').click();
  await expect(gm.getByTestId('battle-drawing')).toHaveCount(0);

  // Area: an Arc dragged to the right, then removed with the Erase tool by clicking it.
  await pickTool(tv, 'template');
  await tv.getByTestId('template-shape').selectOption('arc');
  await tv.getByTestId('template-size').fill('4');
  await drag([0.5, 0.5], [0.7, 0.5]);
  await expect(gm.getByTestId('battle-template')).toHaveCount(1);
  await pickTool(tv, 'erase');
  await tv.mouse.click(...at(0.6, 0.5));
  await expect(gm.getByTestId('battle-template')).toHaveCount(0);

  // A drawing can be removed whole by clicking on it with Erase too, even a thin one.
  await pickTool(tv, 'draw');
  await tv.getByTestId('draw-mode-pen').click();
  await drag([0.2, 0.3], [0.4, 0.5]);
  await expect(gm.getByTestId('battle-drawing')).toHaveCount(1);
  await pickTool(tv, 'erase');
  await tv.mouse.click(...at(0.3, 0.4));
  await expect(gm.getByTestId('battle-drawing')).toHaveCount(0);

  // Areas have their own Clean.
  await pickTool(tv, 'template');
  await tv.getByTestId('template-shape').selectOption('cone');
  await drag([0.5, 0.5], [0.7, 0.5]);
  await expect(gm.getByTestId('battle-template')).toHaveCount(1);
  await tv.getByTestId('clear-templates').click();
  await expect(gm.getByTestId('battle-template')).toHaveCount(0);

  // Ping: a ring appears on the GM's screen
  await pickTool(tv, 'ping');
  await tv.mouse.click(...at(0.6, 0.6));
  await expect(gm.locator('circle.battle-ping')).toHaveCount(1);

  // Ruler: shows the distance in squares on the screen that measures
  await pickTool(tv, 'ruler');
  await tv.mouse.move(...at(0.05, 0.1));
  await tv.mouse.down();
  await tv.mouse.move(...at(0.45, 0.1), { steps: 6 });
  await expect(tv.getByTestId('ruler-distance')).toHaveText('4 squares');
  await tv.mouse.up();
  await expect(tv.getByTestId('ruler-distance')).toHaveCount(0);

  await tvCtx.close();
  await gmCtx.close();
});

test('desktop players have the map tools (not the grid ones) and a pop-out button that opens their sheet alone in a new tab', async ({ browser }) => {
  const pc = `Watcher-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await battleScene(gm, `Arena-${uid()}`);
  await placeToken(gm, pc);

  const ctx = await desktop(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await p.getByTestId('nav-scene').click();
  await expect(p.getByTestId('battle-map')).toBeVisible();
  await expect(token(p, pc)).toBeVisible();
  const tools = p.getByTestId('battle-tools');
  await expect(tools).toBeVisible();
  await expect(tools.getByTestId('tool-draw')).toBeVisible();
  await expect(tools.getByTestId('toggle-grid')).toHaveCount(0);
  await expect(tools.getByTestId('open-grid')).toHaveCount(0);

  // A player's ping reaches the GM.
  await pickTool(tools, 'ping');
  const map = await p.getByTestId('battle-map').boundingBox();
  await p.mouse.click(map.x + map.width / 2, map.y + map.height / 2);
  await expect(gm.locator('.battle-ping')).toHaveCount(1);

  // Pop-out: a new tab with the sheet alone (no top bar, no chat), live.
  const [tab] = await Promise.all([ctx.waitForEvent('page'), tools.getByTestId('pop-out').click()]);
  await expect(tab.getByTestId('popout')).toBeVisible();
  // The pop-out window has no pop-out button of its own.
  await expect(tab.getByTestId('sheet-pop-out')).toHaveCount(0);
  await expect(tab.getByTestId('sheet-name')).toHaveText(pc);
  await expect(tab.getByTestId('whoami')).toHaveCount(0);
  await expect(tab.getByTestId('chat-toggle')).toHaveCount(0);

  // In Scene mode the player's tool bar holds the pop-out button.
  await gm.getByTestId('nav-scene').click();
  await gm.getByTestId('mode-scene').click();
  await expect(p.getByTestId('player-tools').getByTestId('pop-out')).toBeVisible();

  await ctx.close();
  await gmCtx.close();
});

test('combat: players roll their own Initiative, turns run in order, and movement costs AP only on your turn', async ({ browser }) => {
  const pc = `Hero-${uid()}`;
  const npc = `Wolf-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Clash-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();

  const entry = (page, name) => page.getByTestId('combat-entry').filter({ hasText: name });
  const setInitiative = async (name, value) => {
    await entry(gm, name).getByTestId('initiative').click();
    await entry(gm, name).getByTestId('initiative-input').fill(String(value));
    await entry(gm, name).getByTestId('initiative-input').press('Enter');
    await expect(entry(gm, name).getByTestId('initiative')).toHaveText(String(value));
  };

  // Before combat: moving is free and there is no turn text.
  await expect(p.getByTestId('remote-combat')).toHaveCount(0);
  await gm.getByTestId('combat-start').click();
  await expect(entry(tv, pc)).toBeVisible();
  await expect(entry(tv, npc)).toBeVisible();
  await expect(tv.getByTestId('combat-round')).toHaveText('Rolling Initiative');

  // The player rolls their own; the GM rolls the NPC and fixes the numbers.
  await p.getByTestId('roll-initiative').click();
  await expect(p.getByTestId('remote-turn')).toContainText('Waiting for the GM');
  await gm.getByTestId('combat-roll-npcs').click();
  await expect(entry(gm, npc).getByTestId('initiative')).not.toHaveText('?');
  await setInitiative(pc, 20);
  await setInitiative(npc, 3);
  await gm.getByTestId('combat-begin').click();

  await expect(tv.getByTestId('combat-round')).toHaveText('Round 1');
  await expect(entry(tv, pc)).toHaveAttribute('data-active', 'true');
  await expect(p.getByTestId('remote-turn')).toContainText('Your turn');

  // On their own turn a step costs AP, and asks first.
  await p.getByTestId('dpad-E').click();
  await expect(p.getByTestId('confirm-ap-text')).toContainText('Spend 1 AP');
  await p.getByTestId('confirm-ap-no').click();

  await p.getByTestId('end-turn').click();
  await expect(entry(tv, npc)).toHaveAttribute('data-active', 'true');
  await expect(p.getByTestId('remote-turn')).toContainText(`${npc}'s turn`);
  await expect(p.getByTestId('end-turn')).toHaveCount(0);

  await gm.getByTestId('combat-next').click();
  await expect(tv.getByTestId('combat-round')).toHaveText('Round 2');
  await expect(entry(tv, pc)).toHaveAttribute('data-active', 'true');
  await expect(tv.getByTestId('combat-next')).toHaveCount(0); // the Display only watches

  await gm.getByTestId('combat-end').click();
  await expect(tv.getByTestId('combat-bar')).toHaveCount(0);
  await expect(p.getByTestId('remote-combat')).toHaveCount(0);
  await expect(gm.getByTestId('combat-start')).toBeVisible();

  await ctx.close();
  await tvCtx.close();
  await gmCtx.close();
});

test('attacks: the player rolls and it is applied at once; the GM changes it on its card, or reverts it', async ({ browser }) => {
  const pc = `Knight-${uid()}`;
  const npc = `Orc-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  // The Orc has HP to lose.
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  for (const id of ['hp-max', 'hp-current']) {
    await gm.getByTestId(id).fill('30');
    await gm.getByTestId(id).press('Enter');
    await expect(gm.getByTestId(id)).toHaveValue('30');
  }
  await battleScene(gm, `Duel-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  await beginCombat(gm);
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();

  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '4');
  // The cubes on the Battle remote can be tapped to set the AP too.
  await p.getByTestId('remote-ap').getByTestId('ap-cube-set').nth(1).click();
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '2');
  await p.getByTestId('remote-ap').getByTestId('ap-cube-set').nth(3).click();
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '4');
  await p.getByTestId('target-option').filter({ hasText: npc }).click();
  // Attack opens the Arcane tab; the target is mirrored there. Precise Attack (1 AP) makes it a 2 AP attack.
  await p.getByTestId('attack-open').click();
  await expect(p.getByTestId('arcane')).toBeVisible();
  // The Arcane footer shows the same targets as the remote.
  await expect(p.getByTestId('footer-targets')).toContainText(npc);
  await expect(p.getByTestId('arcane-chosen')).toHaveText('Unarmed Attack');
  await p.getByTestId('enhancement').filter({ hasText: 'Precise Attack' }).getByTestId('enh-plus').click();
  await expect(p.getByTestId('arcane-chosen')).toContainText('Precise Attack');
  await expect(p.getByTestId('arcane-modifier')).toContainText('d20 +');
  await expect(p.getByTestId('arcane-modifier')).toContainText('Advantage 1');
  await p.getByTestId('arcane-done').click();
  await p.getByTestId('called-shot-generic').click(); // one target with a body: the called-shot popup

  // It is applied at once (2 AP), nothing pops up on the GM's screen, and the board animates it: a strike from the attacker to the target.
  await expect(gm.getByTestId('fx-attack')).toHaveCount(1);
  await expect(gm.getByTestId('fx-streak').first()).toBeAttached();
  await expect(gm.getByTestId('fx-burst').first()).toBeAttached();
  await p.getByTestId('view-sheet').click();
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '2');
  await expect(gm.getByTestId('attack-card')).toHaveCount(0);

  // The GM's Change on the chat card shows the attack with its target.
  const card = await openChange(gm);
  await expect(card.getByTestId('attack-target')).toHaveAttribute('data-name', npc);
  // Only these can be changed: Advantage, Total, Base damage, damage type, AP cost, statuses and where it hits.
  await expect(card.getByLabel('Natural roll')).toHaveCount(0);
  await expect(card.getByLabel('Add a target')).toHaveCount(0);
  await expect(card.getByTestId('attack-exposed')).toHaveCount(0);
  await card.getByLabel('Attack total').fill('25');
  await card.getByLabel('Base damage').fill('4');
  await card.getByTestId('attack-kind').selectOption('fire');
  // 4 + 2 for a Brutal Hit (+2 more when the random natural roll happens to be a 20).
  await expect(card.getByTestId('attack-outcome')).toContainText('Brutal Hit');
  await expect(card.getByTestId('attack-outcome')).toContainText(/(6|8) damage/);
  await card.getByTestId('attack-apply').click();
  await expect(card).toHaveCount(0);
  // The damage figure beside the target: the struck part, the damage type and how hard it hit.
  await expect(gm.getByTestId('damage-doll')).toHaveAttribute('data-hits', /\w+:fire:(brutal:6|critical:8)/);

  // The attacker still spent 2 AP.
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '2');

  // The result is one card in the chat, with a block per character and coloured keywords; the one before it says Replaced. Only the GM has
  // the buttons.
  await expect(gm.getByTestId('effects-card').first()).toHaveAttribute('data-status', 'replaced');
  const result = gm.getByTestId('effects-card').last();
  await expect(result.getByTestId('effects-block').first()).toContainText(npc);
  await expect(result.locator('[data-keyword="damage"]').first()).toBeVisible();
  await expect(result.locator('[data-keyword="hp"]').first()).toBeVisible();
  await expect(result.locator('[data-keyword="hit"], [data-keyword="crit"]').first()).toBeVisible();
  await result.getByTestId('effects-edit').click();
  await expect(result).toHaveAttribute('data-status', 'applied'); // nothing changes before Apply
  const again = gm.getByTestId('attack-card');
  await expect(again).toBeVisible();
  await expect(again.getByLabel('Base damage')).toHaveValue('4');
  await expect(again.getByTestId('attack-kind')).toHaveValue('fire');
  // Precise Attack rolled 2 d20s. Two levels: the d20 that counted and two more; the same levels always give the same dice.
  await expect(again.getByTestId('attack-dice')).toContainText(/^Dice: \d+, \d+$/);
  await again.getByTestId('change-levels-up').click();
  await again.getByTestId('change-levels-up').click();
  await expect(again.getByTestId('attack-dice')).toContainText(/^Dice: \d+, \d+, \d+$/);
  const dice = await again.getByTestId('attack-dice').textContent();
  await again.getByTestId('change-levels-down').click();
  await expect(again.getByTestId('change-levels')).toHaveText('+1');
  await again.getByTestId('change-levels-up').click();
  await expect(again.getByTestId('attack-dice')).toHaveText(dice);
  await again.getByLabel('Attack total').fill('25');
  await again.getByTestId('attack-apply').click();
  await expect(again).toHaveCount(0);
  const second = gm.getByTestId('effects-card').last();
  await expect(second).toHaveAttribute('data-status', 'applied');
  // Revert takes it all back, including the AP.
  await second.getByTestId('effects-revert').click();
  await expect(second).toHaveAttribute('data-status', 'reverted');
  await expect(second.getByTestId('effects-revert')).toHaveCount(0);
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '4');
  // A reverted attack can be applied again, with the same numbers and dice.
  await second.getByTestId('effects-edit').click();
  await expect(gm.getByTestId('attack-apply')).toHaveText('Apply again');
  await expect(gm.getByTestId('attack-card').getByLabel('Attack total')).toHaveValue('25');
  await gm.getByTestId('attack-apply').click();
  await expect(gm.getByTestId('effects-card').last()).toHaveAttribute('data-status', 'applied');
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '2');
  await gm.getByTestId('chat-toggle').click(); // closed again

  // Another attack: the chat, being closed on the GM's screen, pops the roll up briefly.
  await p.getByTestId('attack-open').click();
  await p.getByTestId('arcane-done').click();
  await p.getByTestId('called-shot-generic').click(); // one target with a body: the called-shot popup
  await expect(gm.getByTestId('chat-popup').first()).toContainText('Weapon Attack Roll');
  await p.getByTestId('view-sheet').click();
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '1');

  await ctx.close();
  await gmCtx.close();
});

test('a click on a token lists what is on it, for everybody and on anybody\'s token; hovering or tapping a square shows its text', async ({ browser }) => {
  const pc = `Reader-${uid()}`;
  const npc = `Cursed-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  // The NPC holds a weapon and is Burning.
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  await gm.getByTestId('add-item').click();
  await gm.getByRole('dialog').getByLabel('Name').fill('Flamberge');
  await gm.getByTestId('item-weapon').check();
  await gm.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await gm.getByTestId('item').filter({ hasText: 'Flamberge' }).getByTestId('item-name').click();
  await gm.getByTestId('item').filter({ hasText: 'Flamberge' }).getByTestId('item-equip-right_hand').click();
  // The Body says what the held item does.
  const held = gm.getByTestId('equipped-item').filter({ hasText: 'Flamberge' });
  await expect(held.getByTestId('item-damage')).toHaveText('1 Slashing');
  await expect(held).toContainText('Physical Defence');
  await expect(held).toContainText('1 AP');
  await gm.getByTestId('add-status').click();
  await gm.getByPlaceholder('Search').fill('Burning');
  await gm.getByTestId('status-option').first().click();
  await gm.getByTestId('status-add-stacks').fill('2');
  await gm.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await battleScene(gm, `Read-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);

  // A player reads the enemy's token (they have no menu on it).
  const ctx = await desktop(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await p.getByTestId('nav-scene').click();
  await token(p, npc).click();
  const info = p.getByTestId('token-info');
  await expect(info).toHaveAttribute('data-name', npc);
  await expect(info.getByTestId('token-info-square')).toHaveCount(1);
  await info.getByTestId('token-info-square').hover();
  await expect(p.getByTestId('token-info-text')).toContainText('Burning 2');
  await expect(p.getByTestId('token-info-text')).toContainText('2 Fire damage at the start of your turn');
  await p.mouse.move(400, 600);
  await expect(p.getByTestId('token-info-text')).toHaveCount(0);
  // A click keeps the text open; it follows the token, and another click elsewhere on the map closes the list.
  await info.getByTestId('token-info-square').click();
  await p.mouse.move(400, 600);
  await expect(p.getByTestId('token-info-text')).toBeVisible();
  await token(p, pc).click();
  await expect(info).toHaveAttribute('data-name', pc);
  await expect(info).toContainText('No effects');
  // The GM gets it beside the token's menu.
  await token(gm, npc).click();
  await expect(gm.getByTestId('token-info').getByTestId('token-info-square')).toHaveCount(1);
  await expect(gm.getByTestId('menu-settings')).toBeVisible();
  await gm.mouse.click(300, 700);
  await expect(gm.getByTestId('token-info')).toHaveCount(0);
  await ctx.close();
  await gmCtx.close();
});

test('targets can be selected many at once and deselected; attacks are blocked without a target or enough AP', async ({ browser }) => {
  const pc = `Ranger-${uid()}`;
  const wolf = `Wolf-${uid()}`;
  const bear = `Bear-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, wolf, 'NPC');
  await createCharacter(gm, bear, 'NPC');
  await battleScene(gm, `Woods-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, wolf);
  await placeToken(gm, bear);
  await beginCombat(gm);
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '4');

  // No target yet: the Attack button is greyed out (and no hint appears, so selecting something shifts nothing).
  await expect(p.getByTestId('attack-open')).toBeDisabled();
  await expect(p.getByTestId('attack-blocked')).toHaveCount(0);

  const option = (name) => p.getByTestId('target-option').filter({ hasText: name });
  await option(wolf).click();
  await option(bear).click();
  await expect(option(wolf)).toHaveAttribute('aria-pressed', 'true');
  await expect(option(bear)).toHaveAttribute('aria-pressed', 'true');
  await expect(token(gm, wolf)).toHaveAttribute('data-targeted', 'true');
  await expect(token(gm, bear)).toHaveAttribute('data-targeted', 'true');
  // Tapping a selected character again deselects it.
  await option(wolf).click();
  await expect(option(wolf)).toHaveAttribute('aria-pressed', 'false');
  await expect(token(gm, wolf)).toHaveAttribute('data-targeted', 'false');
  await expect(token(gm, bear)).toHaveAttribute('data-targeted', 'true');
  await expect(p.getByTestId('attack-open')).toBeEnabled();

  // With 1 AP the 2 AP attack is greyed out.
  for (let i = 0; i < 3; i++) await p.getByTestId('ap-down').click();
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '1');
  await p.getByTestId('attack-open').click();
  await p.getByTestId('enhancement').filter({ hasText: 'Power Attack' }).getByTestId('enh-plus').click();
  await expect(p.getByTestId('arcane-done')).toBeDisabled();
  await expect(p.getByTestId('attack-blocked')).toContainText('Not enough AP');
  await p.getByTestId('enhancement').filter({ hasText: 'Power Attack' }).getByTestId('enh-minus').click();
  await p.getByTestId('arcane-done').click();
  await p.getByTestId('called-shot-generic').click(); // one target with a body: the called-shot popup
  await p.getByTestId('view-sheet').click();

  // It cost the last AP: with 0 AP there is no attack at all.
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '0');
  await expect(p.getByTestId('attack-open')).toBeDisabled();
  await expect(p.getByTestId('attack-blocked')).toContainText('No AP');

  await p.getByTestId('clear-target').click();
  await expect(token(gm, bear)).toHaveAttribute('data-targeted', 'false');
  await ctx.close();
  await gmCtx.close();
});

test('the token menu stands on both sides of the token; the Display has the whole menu; height uses buttons only', async ({ browser }) => {
  const npc = `Bat-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Cave-${uid()}`);
  await placeToken(gm, npc);
  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  await expect(token(tv, npc)).toBeVisible();
  await expect(tv.getByTestId('token-height')).toHaveCount(0);

  // Two circles on each side, the columns centred on the token, none hanging below it.
  // (Move the token away from the screen edge first, where the columns cannot both fit.)
  const map = await gm.getByTestId('battle-map').boundingBox();
  const start = await token(gm, npc).boundingBox();
  await gm.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await gm.mouse.down();
  await gm.mouse.move(map.x + map.width / 2, map.y + map.height / 2, { steps: 8 });
  await gm.mouse.up();
  await expect(token(gm, npc)).not.toHaveAttribute('data-col', '0');
  await token(gm, npc).click(); // a click opens the menu (a right click targets)
  const t = await token(gm, npc).boundingBox();
  const left = await gm.getByTestId('token-menu-left').boundingBox();
  const right = await gm.getByTestId('token-menu-right').boundingBox();
  await expect(gm.getByTestId('token-menu-left').getByRole('button')).toHaveCount(2);
  await expect(gm.getByTestId('token-menu-right').getByRole('button')).toHaveCount(2);
  expect(left.x + left.width).toBeLessThanOrEqual(t.x);
  expect(right.x).toBeGreaterThanOrEqual(t.x + t.width);
  const cy = t.y + t.height / 2;
  expect(Math.abs(left.y + left.height / 2 - cy)).toBeLessThan(12);
  expect(Math.abs(right.y + right.height / 2 - cy)).toBeLessThan(12);
  await gm.getByTestId('token-menu-backdrop').click({ position: { x: 5, y: 5 } });

  // The Display: a plain click on the token opens the same menu. Height goes Up and Down, and Reset.
  await token(tv, npc).click();
  await expect(tv.getByTestId('token-menu-right')).toBeVisible();
  await tv.getByTestId('menu-height').click();
  await expect(tv.getByTestId('height-value')).toHaveText('0');
  await expect(tv.getByTestId('height-down')).toBeDisabled();
  await expect(tv.getByTestId('height-reset')).toBeDisabled();
  await tv.getByTestId('height-up').click();
  await tv.getByTestId('height-up').click();
  await tv.getByTestId('height-up').click();
  await expect(tv.getByTestId('height-value')).toHaveText('3');
  await expect(gm.getByTestId('token-height')).toHaveText('+3 sp.');
  await expect(tv.getByTestId('token-height')).toHaveText('+3 sp.');
  await expect(token(tv, npc)).toHaveAttribute('data-height', '3');
  await tv.getByTestId('height-down').click();
  await expect(gm.getByTestId('token-height')).toHaveText('+2 sp.');
  await tv.getByTestId('height-reset').click();
  await expect(tv.getByTestId('token-height')).toHaveCount(0);
  await tv.getByTestId('height-close').click();

  // Hide and Remove from the Display too.
  await token(tv, npc).click();
  await tv.getByTestId('menu-hide').click();
  await expect(token(tv, npc)).toHaveCount(0);
  await expect(token(gm, npc)).toHaveAttribute('data-hidden', 'true');
  await token(gm, npc).click(); // a click opens the menu (a right click targets)
  await gm.getByTestId('menu-hide').click(); // Reveal
  await expect(token(tv, npc)).toBeVisible();
  await token(tv, npc).click();
  await tv.getByTestId('menu-remove').click();
  await expect(token(gm, npc)).toHaveCount(0);
  await expect(token(tv, npc)).toHaveCount(0);

  await tvCtx.close();
  await gmCtx.close();
});

test('with the grid off tokens move freely and the Ruler measures a straight line; with the grid on they snap to squares again', async ({ browser }) => {
  const pc = `Free-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await battleScene(gm, `Loose-${uid()}`);
  await placeToken(gm, pc);
  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  await expect(token(tv, pc)).toBeVisible();

  const map = await gm.getByTestId('battle-map').boundingBox(); // 10 x 5 squares
  const at = (cols, rows) => [map.x + (cols / 10) * map.width, map.y + (rows / 5) * map.height];
  const dragTo = async (cols, rows) => {
    const b = await token(gm, pc).boundingBox();
    await gm.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await gm.mouse.down();
    const [x, y] = at(cols, rows);
    await gm.mouse.move(x, y, { steps: 8 });
    await gm.mouse.up();
  };
  const colOf = (page) => async () => Number(await token(page, pc).getAttribute('data-col'));
  const rowOf = (page) => async () => Number(await token(page, pc).getAttribute('data-row'));

  // Grid off: the token stays exactly where it is dropped (its centre at 6.77 across and 3.4 down), for everybody.
  await openTools(gm);
  await gm.getByTestId('toggle-grid').click();
  await expect(gm.getByTestId('battle-grid')).toHaveCount(0);
  await dragTo(6.77, 3.4);
  await expect.poll(colOf(tv)).toBeCloseTo(6.27, 1);
  await expect.poll(rowOf(tv)).toBeCloseTo(2.9, 1);
  expect(Number.isInteger(await colOf(gm)())).toBe(false);

  // The Ruler: the straight line, rounded (8.94 is 9; counting squares from square to square it would say 10).
  await pickTool(gm, 'ruler');
  const [ax, ay] = at(1.2, 0.2);
  const [bx, by] = at(9.2, 4.2);
  await gm.mouse.move(ax, ay);
  await gm.mouse.down();
  await gm.mouse.move(bx, by, { steps: 6 });
  await expect(gm.getByTestId('ruler-distance')).toHaveText('9 squares');
  await gm.mouse.up();
  await pickTool(gm, 'select');

  // Grid on: the token keeps its free spot until it is moved; then it lands on a square, and the Ruler counts squares.
  await openTools(gm);
  await gm.getByTestId('toggle-grid').click();
  await expect(gm.getByTestId('battle-grid')).toBeVisible();
  expect(await colOf(gm)()).toBeCloseTo(6.27, 1);
  await pickTool(gm, 'ruler');
  await gm.mouse.move(ax, ay);
  await gm.mouse.down();
  await gm.mouse.move(bx, by, { steps: 6 });
  await expect(gm.getByTestId('ruler-distance')).toHaveText('10 squares');
  await gm.mouse.up();
  await pickTool(gm, 'select');
  await dragTo(7.77, 3.4); // its centre one square on: 7.27 across and 2.9 down, which lands on square (7, 3)
  await expect(token(tv, pc)).toHaveAttribute('data-col', '7');
  await expect(token(tv, pc)).toHaveAttribute('data-row', '3');

  await tvCtx.close();
  await gmCtx.close();
});

test('a desktop player drags their own token and can set its height; the sheet has height buttons too', async ({ browser }) => {
  const pc = `Flyer-${uid()}`;
  const other = `Grounded-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, other, 'PC');
  await battleScene(gm, `Sky-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, other);

  const ctx = await desktop(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await p.getByTestId('nav-scene').click();
  await expect(token(p, pc)).toBeVisible();

  // Dragging their own token works; someone else's does not.
  const map = await p.getByTestId('battle-map').boundingBox();
  const mine = await token(p, pc).boundingBox();
  await p.mouse.move(mine.x + mine.width / 2, mine.y + mine.height / 2);
  await p.mouse.down();
  await p.mouse.move(map.x + (6.5 / 10) * map.width, map.y + (3.5 / 5) * map.height, { steps: 8 });
  await p.mouse.up();
  await expect(token(gm, pc)).toHaveAttribute('data-col', '6');
  await expect(token(gm, pc)).toHaveAttribute('data-row', '3');
  const before = await token(gm, other).getAttribute('data-col');
  const theirs = await token(p, other).boundingBox();
  await p.mouse.move(theirs.x + theirs.width / 2, theirs.y + theirs.height / 2);
  await p.mouse.down();
  await p.mouse.move(map.x + (8.5 / 10) * map.width, map.y + (1.5 / 5) * map.height, { steps: 8 });
  await p.mouse.up();
  await expect(token(gm, other)).toHaveAttribute('data-col', before);

  // Their menu has only Set Height, and no tools.
  await token(p, pc).click();
  await expect(p.getByTestId('menu-height')).toBeVisible();
  await expect(p.getByTestId('menu-hide')).toHaveCount(0);
  await expect(p.getByTestId('menu-remove')).toHaveCount(0);
  await p.getByTestId('menu-height').click();
  await p.getByTestId('height-up').click();
  await expect(gm.getByTestId('token-height').first()).toHaveText('+1 sp.');
  await p.getByTestId('height-close').click();
  await ctx.close();

  // On the phone sheet, next to Movement and Size, the same buttons.
  const phoneCtx = await phone(browser);
  const ph = await phoneCtx.newPage();
  await ph.goto('/');
  await ph.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await expect(ph.getByTestId('sheet-height').getByTestId('height-value')).toHaveText('1');
  await ph.getByTestId('sheet-height').getByTestId('height-up').click();
  await expect(gm.getByTestId('token-height').first()).toHaveText('+2 sp.');
  await ph.getByTestId('sheet-height').getByTestId('height-reset').click();
  await expect(token(gm, pc).getByTestId('token-height')).toHaveCount(0);
  await phoneCtx.close();
  await gmCtx.close();
});

test('areas: named, lit up while drawn, cancelled in the Deadzone, and picked as targets for everyone inside', async ({ browser }) => {
  const pc = `Mage-${uid()}`;
  const npc = `Imp-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Zones-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();

  const map = await gm.getByTestId('battle-map').boundingBox();
  const centre = async (name) => {
    const b = await token(gm, name).boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const [ix, iy] = await centre(npc);
  await pickTool(gm, 'template');
  await gm.getByTestId('template-shape').selectOption('circle');
  await gm.getByTestId('template-size').fill('1');
  // From Token is on and Include Self off: an area started on a token is made from it and leaves that token out.
  await expect(gm.getByTestId('template-from-token')).toHaveAttribute('aria-checked', 'true');
  await expect(gm.getByTestId('template-include-self')).toHaveAttribute('aria-checked', 'false');
  await gm.getByTestId('template-include-self').click();

  // While the area is only being dragged, the characters that would be inside it are lit up; the Deadzone is striped.
  await gm.mouse.move(ix, iy);
  await gm.mouse.down();
  await gm.mouse.move(ix + 10, iy, { steps: 3 });
  await expect(token(gm, npc).getByTestId('token-in-area')).toHaveCount(1);
  await expect(gm.getByTestId('deadzone')).toHaveAttribute('data-active', 'false');
  // Far away (more than 1.5 x the size of the area): the Deadzone is active and nobody is lit.
  await gm.mouse.move(ix + map.width * 0.3, iy, { steps: 6 });
  await expect(gm.getByTestId('deadzone')).toHaveAttribute('data-active', 'true');
  await expect(gm.getByTestId('token-in-area')).toHaveCount(0);
  await gm.mouse.up();
  await expect(gm.getByTestId('battle-template')).toHaveCount(0); // released in the Deadzone: cancelled

  // Released outside it, the area is created with its name, and the highlight is gone.
  await gm.mouse.move(ix, iy);
  await gm.mouse.down();
  await gm.mouse.move(ix + 10, iy, { steps: 3 });
  await gm.mouse.up();
  await expect(gm.getByTestId('battle-template')).toHaveCount(1);
  await expect(gm.getByTestId('battle-template-name')).toHaveText('Circle (1)');
  await expect(gm.getByTestId('token-in-area')).toHaveCount(0);
  await gm.mouse.move(ix, iy);
  await gm.mouse.down();
  await gm.mouse.move(ix + 10, iy, { steps: 3 });
  await gm.mouse.up();
  await expect(gm.getByTestId('battle-template-name').last()).toHaveText('Circle (2)');

  // The player switches the picker to Area and picks it: everyone inside is targeted.
  await expect(p.getByTestId('target-mode')).toHaveAttribute('data-mode', 'individual');
  await p.getByTestId('target-mode').click();
  await expect(p.getByTestId('target-mode')).toHaveAttribute('data-mode', 'area');
  const option = p.getByTestId('area-option').filter({ hasText: 'Circle (1)' });
  await expect(option.getByTestId('area-members')).toContainText(npc);
  await option.click();
  await expect(token(gm, npc)).toHaveAttribute('data-targeted', 'true');
  // The pick is a one-time fill of the individual targets: deselecting by hand sticks, pressing the area again brings it back.
  await p.getByTestId('target-mode').click();
  await p.getByTestId('target-option').filter({ hasText: npc }).click();
  await expect(token(gm, npc)).toHaveAttribute('data-targeted', 'false');
  await p.getByTestId('target-mode').click();
  await option.click();
  await expect(token(gm, npc)).toHaveAttribute('data-targeted', 'true');

  await ctx.close();
  await gmCtx.close();
});

test('areas From Token: locked to the token pressed on, its self is left out unless Include Self is on, and Follow Token moves the area', async ({ browser }) => {
  const pc = `Mage-${uid()}`;
  const npc = `Imp-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Auras-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  const centre = async (name) => {
    const b = await token(gm, name).boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const [ix, iy] = await centre(npc);
  await pickTool(gm, 'template');
  await gm.getByTestId('template-shape').selectOption('circle');
  await gm.getByTestId('template-size').fill('3');

  // An aura around the Imp: the Imp is its self and is left out, the neighbour is lit.
  await gm.mouse.move(ix, iy);
  await gm.mouse.down();
  await gm.mouse.move(ix + 6, iy, { steps: 2 });
  await expect(token(gm, npc).getByTestId('token-in-area')).toHaveCount(0);
  await expect(token(gm, pc).getByTestId('token-in-area')).toHaveCount(1);
  await gm.mouse.up();
  await expect(gm.getByTestId('battle-template')).toHaveCount(1);

  // With Include Self on, the Imp counts too while the area is drawn.
  await gm.getByTestId('template-include-self').click();
  await gm.mouse.move(ix, iy);
  await gm.mouse.down();
  await gm.mouse.move(ix + 6, iy, { steps: 2 });
  await expect(token(gm, npc).getByTestId('token-in-area')).toHaveCount(1);
  await gm.mouse.up();

  // Follow Token: the area moves with the token when it is dragged to another square.
  await gm.getByTestId('template-follow').click();
  await gm.mouse.move(ix, iy);
  await gm.mouse.down();
  await gm.mouse.move(ix + 6, iy, { steps: 2 });
  await gm.mouse.up();
  const named = gm.getByTestId('battle-template-name').last();
  const before = await named.boundingBox();
  await pickTool(gm, 'select');
  const [nx, ny] = await centre(npc);
  const step = (await token(gm, npc).boundingBox()).width;
  await gm.mouse.move(nx, ny);
  await gm.mouse.down();
  await gm.mouse.move(nx, ny + step * 2, { steps: 6 });
  await gm.mouse.up();
  await expect.poll(async () => (await named.boundingBox()).y).toBeGreaterThan(before.y + step);

  await gmCtx.close();
});

test('a character with a selected Tarot Card has a gold star on the map; the star opens the card, or says it is unknown when the GM hid it', async ({ browser }) => {
  const pc = `Seer-${uid()}`;
  const card = `Star-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await battleScene(gm, `Fate-${uid()}`);
  await placeToken(gm, pc);
  await expect(token(gm, pc).getByTestId('tarot-star')).toHaveCount(0);

  // The GM gives the character a card and selects it: the star appears.
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: pc }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('arcane-tab-manifest').click();
  await gm.getByTestId('tarot-add').click();
  await gm.getByTestId('tarot-name').fill(card);
  await gm.getByTestId('tarot-text').fill('A new road.');
  await gm.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(gm.getByTestId('tarot-card').filter({ hasText: card })).toHaveAttribute('data-active', 'false');
  await gm.getByTestId('nav-scene').click();
  await expect(token(gm, pc).getByTestId('tarot-star')).toHaveCount(0); // a card that is not selected shows nothing
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: pc }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('arcane-tab-manifest').click();
  await gm.getByTestId('tarot-card').filter({ hasText: card }).getByTestId('tarot-tap').click();
  await gm.getByTestId('nav-scene').click();
  await expect(token(gm, pc).getByTestId('tarot-star')).toHaveCount(1);

  // The Display taps the star: the card is shown.
  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  await token(tv, pc).getByTestId('tarot-star').click();
  await expect(tv.getByTestId('tarot-info-name')).toHaveText(card);
  await tv.getByTestId('tarot-info-close').click();
  await expect(tv.getByTestId('tarot-info')).toHaveCount(0);

  // The GM hides the card: the Display is only told it is unknown, the GM still sees it.
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: pc }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('arcane-tab-manifest').click();
  await gm.getByTestId('tarot-card').filter({ hasText: card }).getByTestId('tarot-hide').click();
  await expect(gm.getByTestId('tarot-card').filter({ hasText: card })).toHaveAttribute('data-hidden', 'true');
  await token(tv, pc).getByTestId('tarot-star').click();
  await expect(tv.getByTestId('tarot-info-hidden')).toHaveText('This character has an unknown Tarot Card');
  await tv.getByTestId('tarot-info-close').click();
  await gm.getByTestId('nav-scene').click();
  await token(gm, pc).getByTestId('tarot-star').click();
  await expect(gm.getByTestId('tarot-info-name')).toHaveText(card);

  await tvCtx.close();
  await gmCtx.close();
});

test('a status with a Save: the player gets a prompt with the DC and their modifiers, spends AP for Advantage, and the status lands after the roll', async ({ browser }) => {
  const pc = `Mara-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await battleScene(gm, `Saves-${uid()}`);
  await placeToken(gm, pc);
  await beginCombat(gm);
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await expect(p.getByTestId('ap-current')).toHaveAttribute('data-current', '4');

  // The GM gives the character Dazed (a Mental Save) with a hard manual DC, itself the target (a Status needs one).
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: pc }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('footer-targets-toggle').click();
  await gm.getByTestId('target-option').filter({ hasText: pc }).click();
  await gm.getByTestId('footer-targets-toggle').click();
  await gm.getByTestId('spontaneous-open').click();
  await gm.getByTestId('spont-status').check();
  await gm.getByTestId('spont-status-key').selectOption('dazed');
  await gm.getByTestId('spont-status-setup-duration-repeated').click();
  await gm.getByTestId('spont-status-setup-dc-manual').click();
  await gm.getByTestId('spont-status-setup-dc-value').fill('99');
  await gm.getByRole('dialog').getByRole('button', { name: 'Roll', exact: true }).click();
  const card = await openChange(gm);
  await expect(card.getByTestId('attack-status')).toHaveAttribute('data-key', 'dazed');
  await card.getByLabel('Attack total').fill('40');
  await applyChange(gm);

  // The player is asked: the Save, the DC, the modifiers they already have; 0 AP to start with.
  const prompt = p.getByTestId('save-prompt');
  await expect(prompt).toBeVisible();
  await expect(prompt.getByTestId('save-kind')).toHaveText('Mental Save');
  await expect(prompt.getByTestId('save-dc')).toHaveText('99');
  await expect(prompt.getByTestId('save-modifiers')).toContainText('No Advantage or Disadvantage yet.');
  await expect(prompt.getByTestId('save-ap')).toHaveText('0');
  await prompt.getByRole('button', { name: 'More AP' }).click();
  await expect(prompt.getByTestId('save-ap')).toHaveText('1');
  await expect(prompt.getByTestId('save-result-net')).toContainText('Advantage 1');
  await prompt.getByTestId('save-roll').click();
  await expect(prompt).toHaveCount(0);

  // 99 cannot be met: the status lands, Repeated, and the 1 AP for Advantage was spent (the Improvised Action cost 1).
  await p.getByTestId('chat-toggle').click();
  await expect(p.getByTestId('effects-card').last()).toContainText('Failed');
  await p.getByTestId('chat-panel').getByRole('button', { name: 'Close' }).click();
  await expect(p.getByTestId('ap-current')).toHaveAttribute('data-current', '2');
  // (A natural 1 can add an Exposed group of its own, so look at the Repeated one.)
  await expect(p.locator('[data-testid="status-group"][data-duration="repeated"]')).toContainText('Repeated (DC 99)');
  await ctx.close();
  await gmCtx.close();
});

test('areas: Move drags an area, and Ctrl or Shift with the mouse wheel turns the selected one', async ({ browser }) => {
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await battleScene(gm, `Spin-${uid()}`);
  const map = await gm.getByTestId('battle-map').boundingBox();
  const at = (fx, fy) => [map.x + fx * map.width, map.y + fy * map.height];
  await pickTool(gm, 'template');
  await gm.getByTestId('template-shape').selectOption('circle');
  await gm.getByTestId('template-size').fill('1');
  await gm.mouse.move(...at(0.3, 0.5));
  await gm.mouse.down();
  await gm.mouse.move(...at(0.32, 0.5), { steps: 3 });
  await gm.mouse.up();
  const area = gm.getByTestId('battle-template');
  await expect(area).toHaveCount(1);
  const x0 = Number(await area.getAttribute('data-x'));

  // Move mode: the area is dragged to another place and stays there for everybody.
  await gm.getByTestId('template-move').click();
  await expect(gm.getByTestId('template-move')).toHaveAttribute('aria-pressed', 'true');
  await gm.mouse.move(...at(0.3, 0.5));
  await gm.mouse.down();
  await gm.mouse.move(...at(0.5, 0.5), { steps: 8 });
  await gm.mouse.up();
  await expect.poll(async () => Number(await area.getAttribute('data-x'))).toBeGreaterThan(x0 + 1);
  await expect(area).toHaveAttribute('data-selected', 'true');
  const a0 = Number(await area.getAttribute('data-angle'));

  // Ctrl + wheel: 1 degree. Shift + wheel: 15 degrees.
  await gm.keyboard.down('Control');
  await gm.mouse.wheel(0, 100);
  await gm.keyboard.up('Control');
  await expect.poll(async () => Number(await area.getAttribute('data-angle'))).toBe((a0 + 1) % 360);
  await gm.keyboard.down('Shift');
  await gm.mouse.wheel(0, 100);
  await gm.keyboard.up('Shift');
  await expect.poll(async () => Number(await area.getAttribute('data-angle'))).toBe((a0 + 16) % 360);
  // Without a modifier the wheel still zooms the map, and the angle is saved on the server (a second screen sees it).
  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  await expect(tv.getByTestId('battle-template')).toHaveAttribute('data-angle', String((a0 + 16) % 360));

  // Leaving Move mode drops the selection: pressing the empty map draws a new area again.
  await gm.getByTestId('template-move').click();
  await expect(area).toHaveAttribute('data-selected', 'false');
  await tvCtx.close();
  await gmCtx.close();
});

test('the GM can push a setting to every device', async ({ browser }) => {
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  const otherCtx = await phone(browser);
  const other = await otherCtx.newPage();
  await other.goto('/');
  await expect(other.getByTestId('open-settings')).toBeVisible();
  await gm.getByTestId('open-settings-gm').click();
  await expect(gm.getByTestId('deadzone-value')).toHaveText('1.5x');
  await gm.getByTestId('deadzone-range').fill('2.5');
  await expect(gm.getByTestId('deadzone-value')).toHaveText('2.5x');
  // Nothing changed elsewhere until the GM pushes it.
  expect(await other.evaluate(() => localStorage.getItem('tarrot.deadzone'))).toBeNull();
  await gm.getByTestId('force-deadzone').click();
  await expect.poll(() => other.evaluate(() => localStorage.getItem('tarrot.deadzone'))).toBe('2.5');
  // Only the GM has the buttons: the other device's Settings page has none.
  await other.getByTestId('open-settings').click();
  await expect(other.getByTestId('deadzone-value')).toHaveText('2.5x');
  await expect(other.getByTestId('force-deadzone')).toHaveCount(0);
  await otherCtx.close();
  await gmCtx.close();
});

test('the Area size has arrows to the right of the field', async ({ browser }) => {
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await battleScene(gm, `Arrows-${uid()}`);
  await pickTool(gm, 'template');
  const field = gm.getByTestId('template-size');
  await expect(field).toHaveValue('4');
  await gm.getByTestId('template-size-up').click();
  await gm.getByTestId('template-size-up').click();
  await expect(field).toHaveValue('6');
  await gm.getByTestId('template-size-down').click();
  await expect(field).toHaveValue('5');
  const f = await field.boundingBox();
  const up = await gm.getByTestId('template-size-up').boundingBox();
  expect(up.x).toBeGreaterThanOrEqual(f.x + f.width);
  await gmCtx.close();
});

test('arcane: a Weapon item, the range warning, Unique Effects, and Enhancements for one character or for everyone', async ({ browser }) => {
  const pc = `Archer-${uid()}`;
  const npc = `Target-${uid()}`;
  const fury = `Fury-${uid()}`;
  const coat = `Coat-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Range-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();

  // An item with the Weapon switch on: range 0, a d6 bonus die and a Unique Effect.
  await p.getByTestId('add-item').click();
  await p.getByLabel('Name', { exact: true }).fill('Bow');
  await p.getByTestId('item-weapon').check();
  await p.getByLabel('Range', { exact: true }).fill('0');
  await p.getByTestId('add-die').click();
  await p.getByTestId('add-unique').click();
  await p.getByLabel('Effect name').fill('Pin');
  await p.getByLabel('What it does (shown in the chat)').fill('It cannot move.');
  await p.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(p.getByTestId('item')).toHaveAttribute('data-weapon', 'true');
  // A weapon is used only while held: the player takes it in the right hand.
  await p.getByTestId('item').getByRole('button').first().click();
  await p.getByTestId('item-equip-right_hand').click();
  await expect(p.getByTestId('item-equipped')).toHaveAttribute('data-parts', 'right_hand');

  // The GM makes an Enhancement for everyone; the player makes one for their character only.
  await gm.getByTestId('nav-arcane').click();
  await expect(gm.getByTestId('arcane-tab-general')).toBeVisible();
  await gm.getByTestId('add-enhancement').click();
  await gm.getByTestId('enh-name').fill(fury);
  await gm.getByTestId('enh-repeatable').check();
  await gm.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(gm.getByTestId('global-enhancement').filter({ hasText: fury })).toBeVisible();

  await p.getByTestId('target-option').filter({ hasText: npc }).click();
  await p.getByTestId('attack-open').click();
  const enh = (name) => p.getByTestId('enhancement').filter({ hasText: name });
  await expect(enh(fury)).toContainText('Everyone');
  await p.getByTestId('add-enhancement').click();
  await p.getByTestId('enh-name').fill(coat);
  await p.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(enh(coat)).toContainText('This character');
  await expect(gm.getByTestId('global-enhancement').filter({ hasText: coat })).toHaveCount(0); // not shared

  // The weapon is listed; choosing it shows the total modifier and the extra die in the footer.
  await p.getByTestId('weapon-option').filter({ hasText: 'Bow' }).click();
  await expect(p.getByTestId('arcane-chosen')).toHaveText('Bow');
  await expect(p.getByTestId('arcane-modifier')).toContainText('+d6');

  // The target is 1 Space away and the range is 0: a warning first, and the attack still goes ahead.
  await p.getByTestId('arcane-done').click();
  await p.getByTestId('called-shot-generic').click(); // one target with a body: the called-shot popup
  await expect(p.getByTestId('range-warning')).toContainText(npc);
  await p.getByTestId('range-yes').click();
  const card = await openChange(gm);
  await expect(gm.getByRole('dialog', { name: /attacks with Bow/ })).toBeVisible();
  await expect(card.getByTestId('attack-unique')).toContainText('Pin');
  await applyChange(gm);

  await ctx.close();
  await gmCtx.close();
});

test('the grid: pixels, Ctrl + wheel, past the picture, and shown or hidden for everybody per scene', async ({ browser }) => {
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await battleScene(gm, `Grid-${uid()}`);
  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  await expect(tv.getByTestId('battle-grid')).toBeVisible();

  // Turning the grid off is saved for the scene: the Display follows, and so does a page that is opened later.
  await openTools(gm);
  await gm.getByTestId('toggle-grid').click();
  await expect(gm.getByTestId('battle-grid')).toHaveCount(0);
  await expect(tv.getByTestId('battle-grid')).toHaveCount(0);
  await tv.reload();
  await expect(tv.getByTestId('battle-map')).toBeVisible();
  await expect(tv.getByTestId('battle-grid')).toHaveCount(0);
  await openTools(tv);
  await tv.getByTestId('toggle-grid').click(); // the Display may switch it back on
  await expect(gm.getByTestId('battle-grid')).toBeVisible();

  // Size in pixels: the buttons and Ctrl + wheel change it by 1, and the squares are counted again.
  await openTools(gm);
  await gm.getByTestId('open-grid').click();
  const size = Number(await gm.getByTestId('grid-cell').inputValue());
  await gm.getByTestId('grid-cell-up').click();
  await expect(gm.getByTestId('grid-cell')).toHaveValue(String(size + 1));
  await gm.getByTestId('battle-map').hover();
  await gm.keyboard.down('Control');
  await gm.mouse.wheel(0, -100);
  await gm.keyboard.up('Control');
  await expect(gm.getByTestId('grid-cell')).toHaveValue(String(size + 2));
  await gm.keyboard.down('Control');
  await gm.mouse.wheel(0, 100);
  await gm.mouse.wheel(0, 100);
  await gm.keyboard.up('Control');
  await expect(gm.getByTestId('grid-cell')).toHaveValue(String(size));
  await expect(gm.getByTestId('grid-size')).toContainText('10 x 5 squares');

  // A square that only partly fits still counts, and a negative shift starts the grid before the picture.
  await gm.getByTestId('grid-cell').fill(String(Math.round(size * 1.05)));
  await expect(gm.getByTestId('grid-size')).toContainText('10 x 5 squares'); // 9.5 squares wide -> 10
  await gm.getByTestId('grid-ox').fill('-5');
  await expect(gm.getByTestId('grid-ox')).toHaveValue('-5');
  await expect(gm.getByTestId('grid-size')).toContainText('squares');
  await gmCtx.close();
  await tvCtx.close();
});

test('a token is cut from the head of the character\'s picture, and a custom token from the sheet replaces it', async ({ browser }) => {
  const npc = `Knight-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Yard-${uid()}`);
  // A cut-out picture: a 160 px wide figure in the middle of a 240 x 420 picture with transparent sides.
  await addPicturesOnSheet(gm, npc, [await cutOut(gm)]);
  await gm.getByTestId('open-cast').click();
  await gm.getByPlaceholder('Search').fill(npc);
  await placeTokenAt(gm, gm.getByTestId('cast-row').filter({ has: gm.locator(`text="${npc}"`) }));

  // The default face: the top square of the visible figure (160 px wide, so the picture is drawn 240/160 = 150% of the round frame,
  // shifted left by the transparent 40 px and starting at the top).
  const face = token(gm, npc).getByTestId('token-face');
  await expect(face).toHaveAttribute('data-kind', 'default');
  // (The transparent edges are found on a small copy of the picture, so the numbers are within a few per cent.)
  await expect.poll(() => face.evaluate((img) => img.style.width)).not.toBe('');
  const [width, left, top] = await face.evaluate((img) => [img.style.width, img.style.left, img.style.top].map(parseFloat));
  expect(Math.abs(width - 150)).toBeLessThan(3);
  expect(Math.abs(left + 25)).toBeLessThan(2);
  expect(top).toBe(0);

  // A custom token set on the sheet is drawn instead; Use default brings the cut back.
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  await expect(gm.getByTestId('token-preview')).toHaveAttribute('data-kind', 'default');
  await gm.getByTestId('token-file').setInputFiles(await art(gm, 'face'));
  await expect(gm.getByTestId('token-preview')).toHaveAttribute('data-kind', 'custom');
  await expect(gm.getByTestId('token-set')).toHaveText('Change token');
  await gm.getByTestId('nav-scene').click();
  await expect(face).toHaveAttribute('data-kind', 'custom');
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  await gm.getByTestId('token-default').click();
  await expect(gm.getByTestId('token-preview')).toHaveAttribute('data-kind', 'default');
  await gm.getByTestId('nav-scene').click();
  await expect(face).toHaveAttribute('data-kind', 'default');
  await gmCtx.close();
});

async function cutOut(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 420;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(40, 0, 160, 420);
    return c.toDataURL('image/png').split(',')[1];
  });
  return { name: 'cut.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}

test('a double-click on a token or a combat row opens the combat card: the GM any character, a player only their own', async ({ browser }) => {
  const pc = `Carded-${uid()}`;
  const npc = `Brute-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Cards-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);

  // The GM opens the NPC's card from its token and changes its HP there.
  await token(gm, npc).dblclick();
  const card = gm.getByTestId('combat-card');
  await expect(card.getByTestId('combat-card-name')).toHaveText(npc);
  await expect(card.getByTestId('card-stats')).toBeVisible();
  await expect(card.getByTestId('card-masteries')).toBeVisible();
  await expect(card.getByTestId('rest-block')).toBeVisible();
  await expect(card.getByTestId('ox-block')).toBeVisible();
  await card.getByTestId('card-hp-current').fill('-3');
  await card.getByTestId('card-hp-current').press('Enter');
  // A status on the card: a tap on it shows what it does.
  await card.getByTestId('card-add-status').click();
  await gm.locator('[data-testid="status-option"][data-key="blinded"]').click();
  await gm.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
  await expect(card.getByTestId('card-status').filter({ hasText: 'Blinded' })).toBeVisible();
  await card.getByTestId('card-status-info').first().click();
  await expect(gm.getByTestId('card-reading')).toContainText('Cannot see');
  await gm.getByTestId('card-reading-close').click();
  await expect(gm.getByTestId('card-reading')).toHaveCount(0);
  // The card has the Attack Presets (Attack only) and, on its edge, the Basic Actions panel (outside a fight Use costs no AP).
  await expect(card.getByTestId('presets')).toBeVisible();
  await expect(card.getByTestId('preset-edit')).toHaveCount(0);
  // Above the presets: Improvised Action and the Action Builder, which opens over the card.
  await expect(card.getByTestId('open-improvised')).toBeVisible();
  await card.getByTestId('open-builder').click();
  await expect(gm.getByTestId('action-builder')).toBeVisible();
  await gm.getByTestId('builder-close').click();
  await expect(gm.getByTestId('action-builder')).toHaveCount(0);
  await expect(card).toBeVisible();
  await gm.getByTestId('card-actions-toggle').click();
  const panel = gm.getByTestId('card-actions-panel');
  await expect(panel).toBeVisible();
  await expect(card.getByTestId('card-ap')).toHaveAttribute('data-current', '4');
  // Every Basic Action shows at once as a tile: the panel does not scroll.
  await expect(panel.getByTestId('basic-action')).toHaveCount(27);
  expect(await panel.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  // A tap picks a tile: its text, Store and Use show over the bottom of the panel.
  await panel.getByTestId('basic-action').filter({ hasText: 'Full Dodge' }).click();
  await expect(panel.getByTestId('action-picked')).toHaveAttribute('data-name', 'Full Dodge');
  await panel.getByTestId('action-use').click();
  await expect(panel.getByTestId('action-picked')).toHaveCount(0);
  await expect(card.getByTestId('card-effect').filter({ hasText: 'Full Dodge' })).toBeVisible();
  await expect(card.getByTestId('card-ap')).toHaveAttribute('data-current', '4');
  await gm.getByTestId('card-actions-close').click();
  await expect(panel).toHaveCount(0);
  await card.getByTestId('combat-card-close').click();
  await expect(card).toHaveCount(0);
  await token(gm, npc).dblclick();
  await expect(card.getByTestId('card-hp-current')).toHaveValue('-3');
  await card.getByTestId('combat-card-close').click();

  // From the combat order too.
  await gm.getByTestId('combat-start').click();
  await gm.getByTestId('combat-entry').filter({ hasText: pc }).dblclick();
  await expect(card.getByTestId('combat-card-name')).toHaveText(pc);
  await card.getByTestId('combat-card-close').click();
  await gm.getByTestId('combat-end').click().catch(() => {});

  // A player: their own token opens it, someone else's does not.
  const ctx = await desktop(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await p.getByTestId('nav-scene').click();
  await token(p, npc).dblclick();
  await expect(p.getByTestId('combat-card')).toHaveCount(0);
  await token(p, pc).dblclick();
  await expect(p.getByTestId('combat-card').getByTestId('combat-card-name')).toHaveText(pc);
  // Players have Improvised Action there too.
  await expect(p.getByTestId('combat-card').getByTestId('open-improvised')).toBeVisible();

  await ctx.close();
  await gmCtx.close();
});

test('called shots and wounds: one target opens the popup, the GM card shows the part, a Brutal Hit opens a wound on the sheet', async ({ browser }) => {
  const pc = `Duelist-${uid()}`;
  const npc = `Brute-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  // The NPC gets 20 HP, so the hit has HP to take.
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  for (const id of ['hp-max', 'hp-current']) {
    await gm.getByTestId(id).fill('20');
    await gm.getByTestId(id).press('Enter');
  }
  await expect(gm.getByTestId('hp-current')).toHaveValue('20');
  await gm.goto('/');
  await battleScene(gm, `Wounds-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await p.getByTestId('target-option').filter({ hasText: npc }).click();
  await p.getByTestId('attack-open').click();
  await p.getByTestId('arcane-done').click();

  // The popup: the target's body; the player picks the Head (a called shot, no bonus).
  const popup = p.getByTestId('called-shot-dialog');
  await expect(popup).toBeVisible();
  await expect(p.getByTestId('called-shot-strike')).toBeDisabled();
  await popup.locator('[data-testid="body-part"][data-part="head"]').click();
  await expect(p.getByTestId('called-shot-part')).toContainText('Head');
  await p.getByTestId('called-shot-strike').click();
  await expect(popup).toHaveCount(0);

  // The GM changes it: the hit is on the Head, called; a total far above the Defence is a Brutal Hit and opens a wound.
  const card = await openChange(gm);
  await expect(card.getByTestId('attack-hit')).toHaveAttribute('data-part', 'head');
  await expect(card.getByTestId('attack-hit')).toHaveAttribute('data-called', 'true');
  await card.getByLabel('Attack total').fill('40');
  await card.getByLabel('Base damage').fill('10'); // 12 HP: its Save against the wound is DC 34, which it cannot reach
  await expect(card.getByTestId('attack-wound-note')).toBeVisible();
  // Switching to generic shows the +2 on the target's total.
  await card.getByTestId('attack-called').uncheck();
  await expect(card.getByTestId('attack-hit')).toContainText('Total 42');
  await card.getByTestId('attack-called').check();
  await applyChange(gm);

  // On the NPC's sheet the Head carries the wound: its damage bar and its name.
  await gm.goto('/');
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  await gm.locator('[data-testid="body-section"] [data-testid="body-part"][data-part="head"]').click();
  await expect(gm.getByTestId('part-damage')).toHaveAttribute('data-total', /^(12|14)$/); // 10 + 2 for a Brutal Hit (+2 more on a natural 20)
  await expect(gm.getByTestId('part-wound')).toHaveCount(1);
  await expect(gm.getByTestId('active-effect-wound')).toHaveCount(1);

  // Healing the NPC 2 HP: the healing popup opens on the GM's screen; the Head has one wound, so a tap places a point on it.
  const hp = Number(await gm.getByTestId('hp-current').inputValue());
  await gm.getByTestId('hp-current').fill(String(hp + 2));
  await gm.getByTestId('hp-current').press('Enter');
  const heal = gm.getByTestId('heal-dialog');
  await expect(heal).toBeVisible();
  await expect(heal).toHaveAttribute('data-pool', '2');
  // HP is shown; hovering the wound draws a line to the Head and glows what HP the point would bring.
  await expect(heal.getByTestId('heal-hp-now')).toContainText('HP');
  await heal.getByTestId('heal-wound').first().hover();
  await expect(heal.getByTestId('heal-line')).toBeVisible();
  await expect(heal.getByTestId('heal-hp-one')).toBeVisible();
  await expect(heal.locator('[data-testid="body-part-label"]')).toHaveCount(1); // only the Head is hurt
  const placedBefore = Number(await heal.getByTestId('heal-bar-placed').getAttribute('data-value'));
  await heal.locator('[data-testid="body-part"][data-part="head"]').click();
  await expect(heal).toHaveAttribute('data-pool', '1');
  // The bar fills by the point just placed.
  await expect(heal.getByTestId('heal-bar-placed')).toHaveAttribute('data-value', String(placedBefore + 1));
  // Undo takes the point back; Place all places both.
  await heal.getByTestId('heal-undo').click();
  await expect(heal).toHaveAttribute('data-pool', '2');
  await heal.getByTestId('heal-all').click();
  await expect(heal).toHaveAttribute('data-pool', '0');
  await expect(heal.getByTestId('heal-pool')).toContainText('All healing is placed');
  await heal.getByTestId('heal-later').click();
  await expect(heal).toHaveCount(0);
  await expect(gm.getByTestId('part-wound')).toContainText('healed 2 of'); // the Head is still picked on the sheet

  // The GM finds the Wounds library on the Arcane page.
  await gm.getByTestId('nav-arcane').click();
  await expect(gm.getByTestId('wound-library')).toBeVisible();
  await gm.getByTestId('wound-list').selectOption('fire');
  await expect(gm.getByTestId('wound-slot')).toHaveCount(5);
  await expect(gm.getByTestId('wound-slot').first()).toHaveAttribute('data-name', 'Scorched Skin');

  await ctx.close();
  await gmCtx.close();
});

test('on a phone a double tap on a token opens the combat card, which fills the screen but for a margin that closes it', async ({ browser }) => {
  const pc = `Tap-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await battleScene(gm, `Taps-${uid()}`);
  await addPicturesOnSheet(gm, pc, [await art(gm, 'face')]);
  await gm.getByTestId('open-cast').click();
  await gm.getByPlaceholder('Search').fill(pc);
  await placeTokenAt(gm, gm.getByTestId('cast-row').filter({ has: gm.locator(`text="${pc}"`) }), { col: 6, row: 2 }); // clear of the tool bar
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-gm').click();
  await p.getByTestId('nav-scene').click();
  const b = await token(p, pc).boundingBox();
  // Real taps: the second lands on the token menu's backdrop over the token, and the browser's late click must not close the card.
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await p.waitForTimeout(100);
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  const card = p.getByTestId('combat-card');
  await expect(card.getByTestId('combat-card-name')).toHaveText(pc);
  await p.waitForTimeout(400);
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  const view = p.viewportSize();
  expect(box.height).toBeGreaterThan(view.height - 40);
  expect(box.width).toBeGreaterThan(view.width - 40);
  // A tap on the thin margin closes it.
  await p.touchscreen.tap(4, view.height / 2);
  await expect(card).toHaveCount(0);
  await ctx.close();
  await gmCtx.close();
});

test('targeting from the map: right click and T, markers in each user colour in the order they targeted, and the user colour in Settings', async ({ browser }) => {
  const pc = `Hunter-${uid()}`;
  const npc = `Stag-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Hunt-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  const ctx = await desktop(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await p.getByTestId('nav-scene').click();

  // The player right-clicks the Stag: everyone sees one row of markers per side in the player's colour.
  await token(p, npc).click({ button: 'right' });
  const marks = token(gm, npc).getByTestId('target-marks');
  await expect(marks).toBeVisible();
  await expect(token(gm, npc).getByTestId('target-row')).toHaveCount(4);
  await expect(marks).toHaveAttribute('data-users', /^pc:\d+$/);
  await expect(token(gm, npc).locator('[data-testid="target-row"][data-side="top"] [data-testid="target-mark"]')).toHaveCount(1);
  await expect(gm.getByTestId('token-menu')).toHaveCount(0); // a right click no longer opens the menu

  // The GM hovers the Stag and presses T: a second marker, after the player's (the order they targeted it).
  await token(gm, npc).hover();
  await gm.keyboard.press('t');
  await expect(token(p, npc).getByTestId('target-marks')).toHaveAttribute('data-users', /^pc:\d+ gm$/);
  await expect(token(p, npc).locator('[data-testid="target-row"][data-side="left"] [data-testid="target-mark"]')).toHaveCount(2);
  // T on the Hunter: the GM's target moves there (T keeps only the last one); Shift+T on the Stag adds it again.
  await token(gm, pc).hover();
  await gm.keyboard.press('t');
  await expect(token(p, npc).getByTestId('target-marks')).toHaveAttribute('data-users', /^pc:\d+$/);
  await expect(token(p, pc).getByTestId('target-marks')).toHaveAttribute('data-users', 'gm');
  await token(gm, npc).hover();
  await gm.keyboard.press('Shift+T');
  await expect(token(p, npc).getByTestId('target-marks')).toHaveAttribute('data-users', /^pc:\d+ gm$/);
  await expect(token(p, pc).getByTestId('target-marks')).toHaveAttribute('data-users', 'gm');
  // A second right click by the player deselects.
  await token(p, npc).click({ button: 'right' });
  await expect(token(gm, npc).getByTestId('target-marks')).toHaveAttribute('data-users', 'gm');

  // The player changes their colour in Settings: their markers and their name in the chat take it, on every screen.
  await token(p, npc).click({ button: 'right' });
  await p.getByTestId('open-settings-gm').click();
  await p.getByTestId('my-color-input').fill('#00ff00');
  await p.getByTestId('settings-close').click();
  const mine = token(gm, npc).locator('[data-testid="target-mark"]').filter({ has: gm.locator('path[fill="#00ff00"]') });
  await expect(mine.first()).toBeVisible();
  await ctx.close();
  await gmCtx.close();
});

test('on a phone an area is placed on a clear map: everything hides, the drawn area can be dragged, Done sends it; a tap outside a pop-up closes it', async ({ browser }) => {
  const pc = `Pal-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await battleScene(gm, `Field-${uid()}`);
  await placeToken(gm, pc);
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-gm').click();
  await p.getByTestId('nav-scene').click();

  // A new note opens over everything; a clean tap on the space around it closes it.
  await p.getByTestId('scene-note-add').click();
  await expect(p.getByTestId('note-dialog')).toBeVisible();
  await p.mouse.click(200, 60);
  await expect(p.getByTestId('note-dialog')).toHaveCount(0);

  await pickTool(p, 'template');
  await p.getByTestId('template-from-token').click(); // off: start where pressed
  const before = await gm.getByTestId('battle-template').count();
  await p.getByTestId('template-place').click();
  await expect(p.getByTestId('battle-tools')).toBeHidden();
  await expect(p.getByTestId('chat-toggle')).toBeHidden();
  await expect(p.getByTestId('area-place-done')).toBeDisabled();
  const map = await p.getByTestId('battle-map').boundingBox();
  const x = map.x + map.width * 0.4;
  const y = map.y + map.height * 0.5;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 12, y, { steps: 3 });
  await p.mouse.up();
  await expect(p.getByTestId('pending-area')).toHaveCount(1);
  await expect(gm.getByTestId('battle-template')).toHaveCount(before); // only on this screen until Done
  // Dragging moves it.
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + map.width * 0.2, y, { steps: 4 });
  await p.mouse.up();
  await p.getByTestId('area-place-done').click();
  await expect(gm.getByTestId('battle-template')).toHaveCount(before + 1);
  await expect(p.getByTestId('battle-tools')).toBeVisible();

  await ctx.close();
  await gmCtx.close();
});

test('a status added by hand names who put it on; an Improvised Action against a Prone target asks melee or ranged', async ({ browser }) => {
  const pc = `Frail-${uid()}`;
  const npc = `Ogre-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Prone-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);

  // Frightened on the PC, put on by the Ogre (a character in the scene); a status that does not use a source does not ask.
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: pc }).click();
  await gm.getByTestId('add-status').click();
  await gm.locator('[data-testid="status-option"][data-key="blinded"]').click();
  await expect(gm.getByTestId('status-add-by')).toHaveCount(0);
  await gm.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await gm.getByTestId('add-status').click();
  await gm.locator('[data-testid="status-option"][data-key="frightened"]').click();
  await expect(gm.getByTestId('status-add-by').locator('option')).toHaveText(['Nobody', npc]);
  await gm.getByTestId('status-add-by').selectOption({ label: npc });
  await gm.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();

  // The Ogre is Prone.
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  await gm.getByTestId('add-status').click();
  await gm.locator('[data-testid="status-option"][data-key="prone"]').click();
  await gm.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();

  // The player targets the Ogre and makes an Improvised Action with damage: melee or ranged is asked.
  const ctx = await desktop(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await p.getByTestId('target-option').filter({ hasText: npc }).click();
  await p.getByTestId('view-arcane').click();
  await p.getByTestId('spontaneous-open').click();
  await p.getByTestId('spont-damage').check();
  await p.getByRole('dialog').getByRole('button', { name: 'Roll', exact: true }).click();
  await expect(p.getByTestId('melee-question')).toBeVisible();
  await p.getByTestId('melee-no').click();
  await expect(p.getByTestId('melee-question')).toHaveCount(0);
  await gm.getByTestId('chat-toggle').click();
  const sources = gm.locator('[data-testid="roll-card"]').last().getByTestId('roll-advantage');
  await expect(sources).toContainText('Prone');
  await expect(sources).toContainText('Frightened');
  await ctx.close();
  await gmCtx.close();
});

test('leaving an enemy\'s reach on your turn waits for its Opportunity Attack: the GM is asked and passes, then the step goes on', async ({ browser }) => {
  const pc = `Runner-${uid()}`;
  const npc = `Guard-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Gate-${uid()}`);
  await placeToken(gm, pc); // the first free square
  await placeToken(gm, npc); // right beside it
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();

  const entry = (page, name) => page.getByTestId('combat-entry').filter({ hasText: name });
  const setInitiative = async (name, value) => {
    await entry(gm, name).getByTestId('initiative').click();
    await entry(gm, name).getByTestId('initiative-input').fill(String(value));
    await entry(gm, name).getByTestId('initiative-input').press('Enter');
  };
  await gm.getByTestId('combat-start').click();
  await setInitiative(pc, 20);
  await setInitiative(npc, 3);
  await gm.getByTestId('combat-begin').click();
  await expect(p.getByTestId('remote-turn')).toContainText('Your turn');

  await p.getByTestId('free-movement').check();
  const startRow = Number(await token(gm, pc).getAttribute('data-row'));
  await p.getByTestId('dpad-S').click(); // still beside the guard (a diagonal)
  await expect(token(gm, pc)).toHaveAttribute('data-row', String(startRow + 1));
  await p.getByTestId('dpad-S').click(); // out of its reach: it may react first
  await expect(p.getByTestId('reaction-waiting')).toContainText(npc);
  await expect(gm.getByTestId('reaction-prompt')).toContainText(`${pc} leaves the reach of ${npc}`);
  await expect(token(gm, pc)).toHaveAttribute('data-row', String(startRow + 1));
  await gm.getByTestId('reaction-pass').click();
  await expect(token(gm, pc)).toHaveAttribute('data-row', String(startRow + 2));
  await expect(p.getByTestId('reaction-waiting')).toHaveCount(0);
  await ctx.close();
  await gmCtx.close();
});

test('Store a Basic Action with a trigger: it waits on the combat card with Release and Cancel', async ({ browser }) => {
  const npc = `Sentry-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Watch-${uid()}`);
  await placeToken(gm, npc);

  // From the Arcane tab's Basic Actions: Store Dodge, with its trigger.
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('basic-actions-toggle').click();
  await gm.getByTestId('basic-action').filter({ hasText: 'Dodge' }).first().getByTestId('action-store').click();
  await gm.getByTestId('store-trigger').fill('If the archers shoot');
  await gm.getByTestId('store-confirm').click();
  await expect(gm.getByTestId('store-prompt')).toHaveCount(0);

  // On the combat card: the stored action, then Release.
  await gm.getByTestId('nav-scene').click();
  await token(gm, npc).dblclick();
  const card = gm.getByTestId('combat-card');
  await expect(card.getByTestId('stored-name')).toHaveText('Dodge');
  await expect(card.getByTestId('stored-trigger')).toContainText('If the archers shoot');
  await card.getByTestId('stored-release').click();
  await expect(card.getByTestId('stored-box')).toHaveCount(0);
  await gmCtx.close();
});

/* global window, Element */
test('Animations setting: Off, Subtle, Theatrical; a token dragged several squares walks there square by square, except with Off', async ({ browser }) => {
  const pc = `Walker-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await battleScene(gm, `Walk-${uid()}`);
  await placeToken(gm, pc);
  // Every call of element.animate on a token is recorded, to see the walk (it lasts well under a second).
  const spy = () => {
    window.__walks = [];
    const real = Element.prototype.animate;
    Element.prototype.animate = function (frames, opts) {
      if (this.dataset?.testid === 'battle-token') window.__walks.push(frames.length);
      return real.call(this, frames, opts);
    };
  };
  const tvCtx = await desktop(browser);
  await tvCtx.addInitScript(spy);
  const tv = await tvCtx.newPage();
  await tv.goto('/');
  // The setting on the picker: Theatrical, remembered on this device.
  await tv.getByTestId('open-settings').click();
  await expect(tv.getByTestId('setting-motion')).toBeVisible();
  await tv.getByTestId('motion-theatrical').click();
  await expect(tv.locator('html')).toHaveAttribute('data-motion', 'theatrical');
  await tv.reload();
  await expect(tv.locator('html')).toHaveAttribute('data-motion', 'theatrical');
  await tv.getByTestId('pick-display').click();
  await expect(token(tv, pc)).toBeVisible();

  const offCtx = await desktop(browser);
  await offCtx.addInitScript(spy);
  await offCtx.addInitScript(() => localStorage.setItem('tarrot.motion', JSON.stringify('off')));
  const off = await open(offCtx, 'pick-display');
  await expect(off.locator('html')).toHaveAttribute('data-motion', 'off');
  await expect(token(off, pc)).toBeVisible();

  const col = Number(await token(gm, pc).getAttribute('data-col'));
  const row = Number(await token(gm, pc).getAttribute('data-row'));
  const map = await gm.getByTestId('battle-map').boundingBox(); // 10 x 5 squares
  const b = await token(gm, pc).boundingBox();
  await gm.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await gm.mouse.down();
  const to = col + 4 <= 9 ? col + 4 : col - 4;
  await gm.mouse.move(map.x + ((to + 0.5) / 10) * map.width, map.y + ((row + 0.5) / 5) * map.height, { steps: 8 });
  await gm.mouse.up();
  await expect(token(tv, pc)).toHaveAttribute('data-col', String(to));
  // Four squares: five steps of the walk (from where it was to where it is), on the Theatrical screen only.
  await expect.poll(() => tv.evaluate(() => window.__walks)).toEqual([5]);
  await expect(token(off, pc)).toHaveAttribute('data-col', String(to));
  expect(await off.evaluate(() => window.__walks)).toEqual([]);

  await offCtx.close();
  await tvCtx.close();
  await gmCtx.close();
});

test('contested Basic Actions: Shove asks push or Prone and the NPC defends at once; a Taunt on a PC asks its player which roll defends', async ({ browser }) => {
  const pc = `Brawler-${uid()}`;
  const npc = `Bandit-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Alley-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  const ctx = await desktop(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await p.getByTestId('nav-scene').click();
  await token(p, npc).click({ button: 'right' });

  // Shove from the player's Arcane tab: it asks how first, then the Bandit (an NPC) defends with its best roll at once.
  await p.goto('/');
  await p.getByTestId('view-arcane').click();
  await p.getByTestId('basic-actions-toggle').click();
  await p.getByTestId('basic-action').filter({ hasText: 'Shove' }).getByTestId('action-use').click();
  await expect(p.getByTestId('action-options')).toBeVisible();
  await p.getByTestId('action-option').filter({ hasText: 'Knock Prone' }).click();
  await gm.getByTestId('chat-toggle').click();
  const card = gm.getByTestId('effects-card').last();
  await expect(card).toContainText(npc);
  await expect(card).toContainText(/(wins|holds)/);

  // The GM's Bandit taunts the PC: the player is asked which roll defends (Mental Save), and the card follows.
  await gm.getByTestId('chat-toggle').click();
  await gm.getByTestId('nav-scene').click();
  await token(gm, pc).click({ button: 'right' });
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: npc }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('basic-actions-toggle').click();
  await gm.getByTestId('basic-action').filter({ hasText: 'Taunt' }).getByTestId('action-use').click();
  const prompt = p.getByTestId('contest-prompt');
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText('Taunt');
  await prompt.getByTestId('contest-choice').filter({ hasText: 'Mental Save' }).click();
  await expect(prompt).toHaveCount(0);
  await gm.getByTestId('chat-toggle').click();
  await expect(gm.getByTestId('effects-card').last()).toContainText(/(wins|holds)/);
  await ctx.close();
  await gmCtx.close();
});

// ---- 0.2.61 (the sweep) --------------------------------------------------------------------------------------------------------------

test('a double click on Done makes one attack, the pop-up says what came of it, and Escape closes the topmost window', async ({ browser }) => {
  const pc = `Twice-${uid()}`;
  const npc = `Dummy-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Twice-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  await beginCombat(gm);
  const ctx = await desktop(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  // Its own token is in the list too, last, as Self.
  await expect(p.getByTestId('target-option').last()).toContainText('Self');
  await p.getByTestId('target-option').filter({ hasText: npc }).click();
  await p.getByTestId('attack-open').click();
  await p.getByTestId('arcane-done').dblclick();
  await p.getByTestId('called-shot-generic').dblclick();
  await expect(gm.getByTestId('chat-popup').filter({ hasText: 'attacks with' })).toContainText(new RegExp(`${npc}: .*(Hit|Miss)`));
  await p.waitForTimeout(700);
  await p.getByTestId('chat-toggle').click();
  await expect(p.locator('[data-testid="effects-card"][data-kind="attack"]').filter({ hasText: pc })).toHaveCount(1); // the chat is shared by all tests
  await p.getByTestId('chat-panel').getByRole('button', { name: 'Close' }).click();
  await p.getByTestId('view-sheet').click();
  await expect(p.getByTestId('remote-ap')).toHaveAttribute('data-current', '3');

  // Escape: first the Action Builder over the card, then the card.
  await token(gm, pc).dblclick();
  await gm.getByTestId('combat-card').getByTestId('open-builder').click();
  await expect(gm.getByTestId('action-builder')).toBeVisible();
  await gm.keyboard.press('Escape');
  await expect(gm.getByTestId('action-builder')).toHaveCount(0);
  await expect(gm.getByTestId('combat-card')).toBeVisible();
  // In a field it only puts the old value back.
  await gm.getByTestId('card-temp').fill('7');
  await gm.keyboard.press('Escape');
  await expect(gm.getByTestId('card-temp')).toHaveValue('0');
  await expect(gm.getByTestId('combat-card')).toBeVisible();
  await gm.keyboard.press('Escape');
  await expect(gm.getByTestId('combat-card')).toHaveCount(0);
  await ctx.close();
  await gmCtx.close();
});

test('a fight waits with its scene, marked with a red C, and can be ended from the list; Grappled has Escape', async ({ browser }) => {
  const pc = `Held-${uid()}`;
  const npc = `Holder-${uid()}`;
  const arena = `Arena-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, arena);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  await beginCombat(gm);

  // Grappled by the NPC, put on by hand; the row's Escape rolls the contest (1 AP).
  await token(gm, pc).dblclick();
  const card = gm.getByTestId('combat-card');
  await card.getByTestId('card-add-status').click();
  await gm.locator('[data-testid="status-option"][data-key="grappled"]').click();
  await gm.getByTestId('status-add-by').selectOption({ label: npc });
  await gm.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
  await card.getByTestId('card-status-info').first().click();
  await gm.getByTestId('status-escape').click();
  await gm.keyboard.press('Escape');
  await expect(card.getByTestId('card-ap')).toHaveAttribute('data-current', '3');
  await card.getByTestId('combat-card-close').click();
  await gm.getByTestId('chat-toggle').click();
  await expect(gm.getByTestId('effects-card').last()).toContainText('tries to escape');
  await gm.getByTestId('chat-panel').getByRole('button', { name: 'Close' }).click();

  // No scene open: the fight is still there, marked, and ends from the scene's row.
  await gm.getByTestId('open-scenes').click();
  const row = gm.getByTestId('scene-row').filter({ hasText: arena });
  await expect(row.getByTestId('scene-fight')).toHaveText('C');
  await row.getByRole('button').first().click();
  await row.getByTestId('deactivate-scene').click();
  await expect(row.getByTestId('activate-scene')).toBeVisible();
  await expect(row.getByTestId('scene-fight')).toBeVisible();
  await row.getByTestId('activate-scene').click();
  await gm.getByTestId('scenes-drawer').getByRole('button', { name: 'Close' }).click();
  await expect(gm.getByTestId('combat-round')).toHaveText('Round 1');
  await gm.getByTestId('open-scenes').click();
  await row.getByRole('button').first().click();
  await row.getByTestId('scene-end-combat').click();
  await expect(row.getByTestId('scene-fight')).toHaveCount(0);
  await gm.keyboard.press('Escape');
  await expect(gm.getByTestId('scenes-drawer')).toHaveCount(0);
  await expect(gm.getByTestId('combat-start')).toBeVisible();
  await gmCtx.close();
});

test('an attack on a hidden creature: the players read "Someone unseen", the GM its name', async ({ browser }) => {
  const pc = `Seer-${uid()}`;
  const npc = `Lurker-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await battleScene(gm, `Dark-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  await token(gm, npc).click();
  await gm.getByTestId('menu-hide').click();
  await expect(token(gm, npc)).toHaveAttribute('data-hidden', 'true');
  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  // The GM makes the PC attack it, from the card.
  await token(gm, pc).dblclick();
  await gm.getByTestId('combat-card').getByTestId('target-option').filter({ hasText: npc }).click();
  await gm.getByTestId('combat-card').getByTestId('open-builder').click();
  await gm.getByTestId('builder-action').filter({ hasText: 'Unarmed Attack' }).click();
  await gm.getByTestId('builder-go').click();
  await gm.getByTestId('called-shot-generic').click();
  await p.getByTestId('chat-toggle').click();
  await expect(p.getByTestId('effects-card').filter({ hasText: pc }).getByTestId('effects-block').first()).toHaveAttribute('data-name', 'Someone unseen');
  await expect(p.getByTestId('chat-panel')).not.toContainText(npc);
  await gm.getByTestId('combat-card-close').click();
  await gm.getByTestId('chat-toggle').click();
  const card = gm.getByTestId('effects-card').filter({ hasText: pc });
  await expect(card.getByTestId('effects-block').first()).toHaveAttribute('data-name', npc);
  await expect(card.getByTestId('effects-edit')).toBeVisible();
  await ctx.close();
  await gmCtx.close();
});

test('a Manifestation is cast over a Turn, turns a gold circle under its caster, and is released at the start of the next one', async ({ browser }) => {
  const pc = `Seer-${uid()}`;
  const npc = `Troll-${uid()}`;
  const gmCtx = await desktop(browser);
  const gm = await open(gmCtx, 'pick-gm');
  await createCharacter(gm, pc, 'PC');
  await createCharacter(gm, npc, 'NPC');
  await gm.getByTestId('character-row').filter({ hasText: pc }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('arcane-tab-manifest').click();
  await gm.getByTestId('manifest-manifestations').click();
  await gm.getByTestId('manifestation-add').click();
  await gm.getByTestId('manifestation-name').fill('Sunbrand');
  await gm.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(gm.getByTestId('manifestation-turns')).toHaveText('1 Turn(s) to cast');
  await battleScene(gm, `Rite-${uid()}`);
  await placeToken(gm, pc);
  await placeToken(gm, npc);
  await beginCombat(gm);

  const pCtx = await phone(browser);
  const p = await pCtx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await p.getByTestId('view-arcane').click();
  await p.getByTestId('arcane-tab-manifest').click();
  await p.getByTestId('manifest-manifestations').click();
  await p.getByTestId('manifestation-use').click();
  await expect(p.getByTestId('arcane-done')).toHaveText('Cast it'); // no target is needed yet
  await p.getByTestId('arcane-done').click();
  await expect(p.getByTestId('cast-box')).toHaveAttribute('data-ready', 'false');
  await expect(token(gm, pc).getByTestId('cast-circle')).toBeVisible();
  await expect(gm.getByTestId('combat-casting')).toHaveText('Casting 1/1');
  await p.getByTestId('footer-targets-toggle').click();
  await p.getByTestId('target-option').filter({ hasText: npc }).click();

  await gm.getByTestId('combat-next').click();
  await expect(gm.getByTestId('combat-casting')).toHaveText('Casting 1/1'); // the Troll's turn
  await gm.getByTestId('combat-next').click();
  await expect(p.getByTestId('cast-box')).toHaveAttribute('data-ready', 'true');
  // Ending the turn now would lose it: that is asked first.
  await gm.getByTestId('combat-next').click();
  await expect(gm.getByRole('dialog')).toContainText('Sunbrand is ready and will be lost');
  await gm.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

  await p.getByTestId('cast-release').click();
  await expect(p.getByTestId('builder-targets')).toContainText(npc);
  await p.getByTestId('builder-go').click();
  await p.getByTestId('called-shot-generic').click();
  await expect(p.getByTestId('cast-box')).toHaveCount(0);
  await expect(token(gm, pc).getByTestId('cast-circle')).toHaveCount(0);
  await pCtx.close();
  await gmCtx.close();
});
