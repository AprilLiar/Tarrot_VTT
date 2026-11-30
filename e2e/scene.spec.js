/* global document */
import { test, expect } from '@playwright/test';
import { addPicturesOnSheet, art } from './helpers.js';

const uid = () => Math.random().toString(36).slice(2, 8);

// A 1x1 red PNG. The app resizes and re-encodes uploads in the browser before sending.
const PNG = {
  name: 'art.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  ),
};

const desktop = (browser) => browser.newContext({ viewport: { width: 1280, height: 800 } });
const phone = (browser) => browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function open(context, role) {
  const page = await context.newPage();
  await page.goto('/');
  await page.getByTestId(role).click();
  return page;
}

async function gmPage(browser) {
  const context = await desktop(browser);
  const page = await open(context, 'pick-gm');
  return { context, page };
}

async function createCharacter(gm, name, type) {
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: type, exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
}

async function createAndActivateScene(gm, name) {
  await gm.getByTestId('nav-scene').click();
  await gm.getByTestId('open-scenes').click();
  await gm.getByTestId('new-scene').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByTestId('scene-file').setInputFiles(PNG);
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await gm.getByTestId('scene-row').filter({ hasText: name }).getByRole('button').first().click();
  await gm.getByTestId('activate-scene').click();
  await gm.getByTestId('scenes-drawer').getByRole('button', { name: 'Close' }).click();
  // The stage mode outlives scenes (Battle tests may have left it on Battle).
  await gm.getByTestId('mode-scene').click();
  await expect(gm.getByTestId('scene-title')).toHaveText(name);
}

// Opens the Cast drawer, gives the character a picture if needed, and summons it.
async function summon(gm, name) {
  await addPicturesOnSheet(gm, name, [await art(gm)]);
  await gm.getByTestId('open-cast').click();
  const row = gm.getByTestId('cast-row').filter({ has: gm.locator(`text="${name}"`) });
  await row.getByTestId('summon-cast').click(); // the row itself opens the Summon dialog
  await gm.getByTestId('summon-pick').first().click(); // Summon always asks which picture, also for a character with only one
  await expect(row.getByTestId('cast-where')).toBeVisible();
  await gm.getByTestId('cast-drawer').getByRole('button', { name: 'Close' }).click();
}

const figure = (page, name) => page.getByTestId('stage-figure').filter({ has: page.getByText(name, { exact: true }) });

test('the GM builds a scene; the Display shows it with PCs on the left and NPCs on the right', async ({ browser }) => {
  const pc = `Aria-${uid()}`;
  const npc = `Goblin-${uid()}`;
  const scene = `Tavern-${uid()}`;
  const gm = await gmPage(browser);
  await createCharacter(gm.page, pc, 'PC');
  await createCharacter(gm.page, npc, 'NPC');

  const tv = await desktop(browser);
  const display = await open(tv, 'pick-display');

  await createAndActivateScene(gm.page, scene);
  await expect(display.getByTestId('scene-background')).toBeVisible();
  await summon(gm.page, pc);
  await summon(gm.page, npc);

  await expect(figure(display, pc)).toBeVisible();
  await expect(figure(display, npc)).toBeVisible();
  await expect(display.getByTestId('name-plaque').filter({ hasText: pc })).toBeVisible();
  const left = await figure(display, pc).boundingBox();
  const right = await figure(display, npc).boundingBox();
  expect(left.x).toBeLessThan(right.x);
  // The Display has no drawers, chat or roster.
  await expect(display.getByTestId('open-cast')).toHaveCount(0);
  await expect(display.getByTestId('chat-toggle')).toHaveCount(0);

  // With no active scene the Display waits.
  await gm.page.getByTestId('open-scenes').click();
  await gm.page.getByTestId('scene-row').filter({ hasText: scene }).getByRole('button').first().click();
  await gm.page.getByTestId('deactivate-scene').click();
  await expect(display.getByTestId('no-scene')).toBeVisible();

  await tv.close();
  await gm.context.close();
});

test('Hide makes a character vanish for the Display and desktop players, and half-transparent for the GM', async ({ browser }) => {
  const pc = `Hero-${uid()}`;
  const npc = `Ghost-${uid()}`;
  const gm = await gmPage(browser);
  await createCharacter(gm.page, pc, 'PC');
  await createCharacter(gm.page, npc, 'NPC');
  await createAndActivateScene(gm.page, `Crypt-${uid()}`);
  await summon(gm.page, pc);
  await summon(gm.page, npc);

  const tv = await desktop(browser);
  const display = await open(tv, 'pick-display');
  const playerCtx = await desktop(browser);
  const player = await playerCtx.newPage();
  await player.goto('/');
  await player.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await player.getByTestId('nav-scene').click();
  await expect(figure(display, npc)).toBeVisible();
  await expect(figure(player, npc)).toBeVisible();

  // Right-click opens the circles: Token Settings and Hide.
  await figure(gm.page, npc).click({ button: 'right' });
  await expect(gm.page.getByTestId('menu-settings')).toBeVisible();
  await gm.page.getByTestId('menu-hide').click();
  await expect(figure(gm.page, npc)).toHaveAttribute('data-hidden', 'true');

  await expect(figure(display, npc)).toHaveCount(0);
  await expect(figure(player, npc)).toHaveCount(0);
  await expect(display.getByText(npc)).toHaveCount(0); // the name plaque is gone too
  await expect(figure(gm.page, npc)).toHaveAttribute('data-hidden', 'true');
  await expect(figure(gm.page, npc)).toHaveClass(/opacity-50/);
  // The other character is unaffected.
  await expect(figure(display, pc)).toBeVisible();

  // Reveal brings it back for everyone.
  await figure(gm.page, npc).click({ button: 'right' });
  await expect(gm.page.getByTestId('menu-hide')).toHaveText('Reveal');
  await gm.page.getByTestId('menu-hide').click();
  await expect(figure(display, npc)).toBeVisible();
  await expect(figure(player, npc)).toBeVisible();

  await playerCtx.close();
  await tv.close();
  await gm.context.close();
});

test('Token Settings changes the size and removes a character from the stage', async ({ browser }) => {
  const npc = `Troll-${uid()}`;
  const gm = await gmPage(browser);
  await createCharacter(gm.page, npc, 'NPC');
  await createAndActivateScene(gm.page, `Bridge-${uid()}`);
  await summon(gm.page, npc);

  const tv = await desktop(browser);
  const display = await open(tv, 'pick-display');
  const before = await figure(display, npc).boundingBox();

  await figure(gm.page, npc).click({ button: 'right' });
  await gm.page.getByTestId('menu-settings').click();
  const slider = gm.page.getByTestId('scale-slider');
  await slider.fill('0.5');
  await slider.dispatchEvent('pointerup');
  await expect.poll(async () => (await figure(display, npc).boundingBox()).height).toBeLessThan(before.height * 0.7);

  await gm.page.getByTestId('dismiss').click();
  await expect(figure(display, npc)).toHaveCount(0);

  await tv.close();
  await gm.context.close();
});

test('the Display can zoom and pan its own view without affecting anyone else', async ({ browser }) => {
  const gm = await gmPage(browser);
  await createAndActivateScene(gm.page, `Hall-${uid()}`);
  const tv = await desktop(browser);
  const display = await open(tv, 'pick-display');

  await display.getByTestId('zoom-in').click();
  await display.getByTestId('zoom-in').click();
  await expect(display.getByTestId('zoom-reset')).not.toHaveText('100%');
  const transform = await display.getByTestId('scene-world').evaluate((el) => el.style.transform);
  expect(transform).toMatch(/scale\((1\.\d+|[2-4])/);
  await expect(gm.page.getByTestId('scene-world')).toHaveCSS('transform', /matrix\(1, 0, 0, 1, 0, 0\)|none/);

  await display.getByTestId('zoom-reset').click();
  await expect(display.getByTestId('zoom-reset')).toHaveText('100%');

  await tv.close();
  await gm.context.close();
});

test('figures can be dragged anywhere, even off the picture, by the Display and by a player for their own PC', async ({ browser }) => {
  const a = `Alpha-${uid()}`;
  const pc = `Hero-${uid()}`;
  const gm = await gmPage(browser);
  await createCharacter(gm.page, a, 'NPC');
  await createCharacter(gm.page, pc, 'PC');
  await createAndActivateScene(gm.page, `Arena-${uid()}`);
  await summon(gm.page, a);
  await summon(gm.page, pc);

  const tv = await desktop(browser);
  const display = await open(tv, 'pick-display');
  await expect(figure(display, a).getByTestId('figure-hit')).toBeVisible(); // the picture has loaded: only the character takes a drag
  await expect(figure(display, a)).toHaveAttribute('data-free', 'false');
  const x0 = Number(await figure(display, a).getAttribute('data-x'));

  // The Display drags the NPC to the left and up.
  const box = await figure(display, a).getByTestId('figure-hit').boundingBox();
  await display.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await display.mouse.down();
  await display.mouse.move(box.x + box.width / 2 - 500, box.y + box.height / 2 - 150, { steps: 8 });
  await display.mouse.up();
  await expect(figure(gm.page, a)).toHaveAttribute('data-free', 'true');
  const moved = Number(await figure(gm.page, a).getAttribute('data-x'));
  expect(moved).toBeLessThan(x0 - 0.1);
  await expect.poll(async () => Number(await figure(display, a).getAttribute('data-x'))).toBeCloseTo(moved, 2);

  // Dragging far past the edge of the screen is allowed (up to a point).
  const box2 = await figure(display, a).getByTestId('figure-hit').boundingBox();
  await display.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
  await display.mouse.down();
  await display.mouse.move(-200, box2.y + box2.height / 2, { steps: 8 });
  await display.mouse.up();
  await expect.poll(async () => Number(await figure(gm.page, a).getAttribute('data-x'))).toBeLessThan(0);

  // A figure lost off screen comes back with Reset position in its Token Settings (its menu opens with a right-click).
  await figure(gm.page, a).getByTestId('figure-hit').dispatchEvent('contextmenu');
  await gm.page.getByTestId('menu-settings').dispatchEvent('click'); // the menu of a figure off the screen is squeezed at the edge
  await gm.page.getByTestId('reset-position').click();
  await expect(figure(gm.page, a)).toHaveAttribute('data-free', 'false');
  await gm.page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();

  // A desktop player can drag their own PC, but not the NPC.
  const playerCtx = await desktop(browser);
  const player = await playerCtx.newPage();
  await player.goto('/');
  await player.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await player.getByTestId('nav-scene').click();
  await expect(figure(player, pc)).toBeVisible();
  const pb = await figure(player, pc).getByTestId('figure-hit').boundingBox();
  await player.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await player.mouse.down();
  await player.mouse.move(pb.x + pb.width / 2 + 200, pb.y + pb.height / 2 - 100, { steps: 8 });
  await player.mouse.up();
  await expect(figure(gm.page, pc)).toHaveAttribute('data-free', 'true');
  const nb = await figure(player, a).boundingBox();
  await player.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2);
  await player.mouse.down();
  await player.mouse.move(nb.x + nb.width / 2 + 200, nb.y + nb.height / 2 - 100, { steps: 8 });
  await player.mouse.up();
  await expect(figure(gm.page, a)).toHaveAttribute('data-free', 'false');

  await playerCtx.close();
  await tv.close();
  await gm.context.close();
});

test('a phone player has no Scene, but can join and leave the stage from the sheet', async ({ browser }) => {
  const pc = `Mobi-${uid()}`;
  const gm = await gmPage(browser);
  await createCharacter(gm.page, pc, 'PC');
  await createAndActivateScene(gm.page, `Camp-${uid()}`);

  const ctx = await phone(browser);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: pc }).click();
  await expect(p.getByTestId('sheet-name')).toHaveText(pc);
  await expect(p.getByTestId('nav-scene')).toHaveCount(0);
  await p.goto('/scene');
  await expect(p.getByTestId('sheet-name')).toHaveText(pc); // redirected back, no Scene on a phone

  await p.getByTestId('join-stage').click(); // no picture yet
  await expect(p.getByRole('status').filter({ hasText: 'Add a picture' })).toBeVisible();
  await p.getByTestId('picture-file').setInputFiles(PNG);
  await expect(p.getByTestId('picture')).toHaveCount(1);
  await p.getByTestId('join-stage').click();
  await expect(p.getByTestId('leave-stage')).toBeVisible();
  await expect(figure(gm.page, pc)).toBeVisible();

  await p.getByTestId('leave-stage').click();
  await expect(p.getByTestId('join-stage')).toBeVisible();
  await expect(figure(gm.page, pc)).toHaveCount(0);

  await ctx.close();
  await gm.context.close();
});

test('a phone GM sees the scene and can hide a character by tapping it', async ({ browser }) => {
  const npc = `Imp-${uid()}`;
  const gm = await gmPage(browser);
  await createCharacter(gm.page, npc, 'NPC');
  await createAndActivateScene(gm.page, `Lair-${uid()}`);
  await summon(gm.page, npc);

  const ctx = await phone(browser);
  const p = await open(ctx, 'pick-gm');
  await p.getByTestId('nav-scene').click();
  await expect(figure(p, npc)).toBeVisible();
  await figure(p, npc).tap();
  await p.getByTestId('menu-hide').tap();
  await expect(figure(p, npc)).toHaveAttribute('data-hidden', 'true');

  await ctx.close();
  await gm.context.close();
});

test('the Cast drawer keeps characters in folders that start collapsed; names sit above the figures', async ({ browser }) => {
  const folder = `Party-${uid()}`;
  const inside = `Inside-${uid()}`;
  const outside = `Outside-${uid()}`;
  const { context, page: gm } = await gmPage(browser);
  await gm.getByTestId('new-folder').click();
  await gm.getByLabel('Name').fill(folder);
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(inside);
  await gm.getByLabel('Folder').selectOption({ label: folder });
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await createCharacter(gm, outside, 'PC');
  await createAndActivateScene(gm, `Hall-${uid()}`);

  await gm.getByTestId('open-cast').click();
  const folderButton = gm.getByTestId('cast-folder').filter({ hasText: folder });
  await expect(folderButton).toHaveAttribute('aria-expanded', 'false');
  await expect(gm.getByTestId('cast-row').filter({ hasText: outside })).toBeVisible(); // not in a folder: always listed
  await expect(gm.getByTestId('cast-row').filter({ hasText: inside })).toHaveCount(0);
  await folderButton.click();
  await expect(folderButton).toHaveAttribute('aria-expanded', 'true');
  const row = gm.getByTestId('cast-row').filter({ hasText: inside });
  await expect(row).toBeVisible();
  await folderButton.click();
  await expect(row).toHaveCount(0);
  // A search opens the folders that hold a match.
  await gm.getByPlaceholder('Search').fill(inside);
  await expect(row).toBeVisible();

  await gm.getByTestId('cast-drawer').getByRole('button', { name: 'Close' }).click();
  await addPicturesOnSheet(gm, inside, [await art(gm)]);
  await gm.getByTestId('open-cast').click();
  await gm.getByPlaceholder('Search').fill(inside);
  await row.getByTestId('summon-cast').click();
  await gm.getByTestId('summon-pick').first().click();
  await expect(gm.getByTestId('summon-dialog')).toHaveCount(0);
  await gm.getByTestId('cast-drawer').getByRole('button', { name: 'Close' }).click();

  // The name plaque is above the picture.
  const fig = figure(gm, inside);
  const plaque = await fig.getByTestId('name-plaque').boundingBox();
  const picture = await fig.locator('img').boundingBox();
  expect(plaque.y + plaque.height).toBeLessThanOrEqual(picture.y + 1);
  await context.close();
});

test('scene notes: a note and a card are made from the row; hovering a note shows its whole text in a bubble; a card is shown to everyone', async ({ browser }) => {
  const gm = await gmPage(browser);
  const g = gm.page;
  await createAndActivateScene(g, `Notes-${uid()}`);
  await g.getByTestId('scene-note-add').click();
  await g.getByTestId('note-kind-note').click();
  await g.getByTestId('note-body').fill('The innkeeper lies.\nHe hides the key.');
  await g.getByTestId('note-save').click();
  await expect(g.getByTestId('scene-note')).toHaveCount(1);

  // Hover: a speech bubble under the note with all of it; it goes when the pointer leaves.
  const bubble = g.getByTestId('note-bubble');
  await expect(bubble).toBeHidden();
  await g.getByTestId('scene-note').first().hover();
  await expect(bubble).toBeVisible();
  // Centred under its note from the very first frame (it once started off to the left and then snapped into place).
  const centres = await g.evaluate(() => {
    const b = document.querySelector('[data-testid="note-bubble"]').getBoundingClientRect();
    const n = document.querySelector('[data-testid="scene-note"]').getBoundingClientRect();
    return [b.left + b.width / 2, n.left + n.width / 2];
  });
  expect(Math.abs(centres[0] - centres[1])).toBeLessThan(2);
  await expect(bubble).toContainText('The innkeeper lies.');
  await expect(bubble).toContainText('He hides the key.');
  const note = await g.getByTestId('scene-note').first().boundingBox();
  const box = await bubble.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(note.y + note.height - 6); // under the note (it slides in by a few pixels)
  await g.mouse.move(5, 700);
  await expect(bubble).toBeHidden();

  // A card: its title and second line; Show to everyone plays it on the Display.
  const tvCtx = await desktop(browser);
  const tv = await open(tvCtx, 'pick-display');
  await g.getByTestId('scene-note-add').click();
  await g.getByTestId('note-kind-card').click();
  await g.getByTestId('note-title').fill('Chapter Two');
  await g.getByTestId('note-subtitle').fill('The Long Night');
  await g.getByTestId('note-save').click();
  await g.getByTestId('scene-note').nth(1).hover();
  await expect(g.getByTestId('note-bubble')).toContainText('Chapter Two');
  await g.getByTestId('scene-note').nth(1).click();
  await g.getByTestId('note-show').click();
  await expect(tv.getByTestId('card-cutscene')).toContainText('Chapter Two');

  await tvCtx.close();
  await gm.context.close();
});
