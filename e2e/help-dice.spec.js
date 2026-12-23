import { test, expect } from '@playwright/test';

// Every window a test opens is closed after it: a GM window left open keeps its music player running and upsets later tests (the music
// test failed after these, its GM panel closed by the leftover screen).
test.afterEach(async ({ browser }) => {
  for (const c of browser.contexts()) await c.close();
});

const uid = () => Math.random().toString(36).slice(2, 8);

async function createPc(gm, name) {
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'PC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
}

test('Help Dice: granted by an Improvised Action, asked before a roll, spent once; Temp HP bar', async ({ browser }) => {
  const name = `Helper-${uid()}`;
  const gmCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const gm = await gmCtx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();

  // The GM gives the character a Help Die and Temp HP with no targets (the actor gets them).
  await gm.getByTestId('character-row').filter({ hasText: name }).click();
  await gm.getByTestId('view-arcane').click();
  // Targets follow who acts (0.2.49): the GM's own list is used here, so the GM clears what earlier tests left targeted.
  await expect(gm.getByTestId('spontaneous-open')).toBeVisible(); // the page is fetched when it is opened
  const aim = gm.getByTestId('footer-targets-toggle');
  if (await aim.count()) {
    await aim.click();
    if (await gm.getByTestId('clear-target').count()) await gm.getByTestId('clear-target').dispatchEvent('click'); // an earlier test's Attacks badge may cover it
    await expect(gm.getByTestId('footer-targets')).toHaveText('None');
    await aim.click();
  }
  await gm.getByTestId('spontaneous-open').click();
  await gm.getByTestId('spont-help').check();
  await gm.getByTestId('spont-die-8').click();
  await gm.getByTestId('spont-temp').check();
  await gm.getByRole('dialog').getByRole('button', { name: 'Give', exact: true }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();

  await expect(p.getByTestId('help-track')).toHaveAttribute('data-count', '1');
  await expect(p.getByTestId('temp-hp')).not.toHaveValue('0');

  // A roll asks about the die; Proceed with nothing selected keeps it.
  await p.getByTestId('roll-attr-strength').click();
  await p.getByTestId('roll-confirm').click();
  await expect(p.getByTestId('help-dialog')).toBeVisible();
  await p.getByTestId('help-proceed').click();
  await expect(p.getByTestId('help-track')).toHaveAttribute('data-count', '1');
  await p.reload(); // closes the chat the roll opened
  await expect(p.getByTestId('help-track')).toHaveAttribute('data-count', '1');

  // Selecting then unselecting, then selecting again and proceeding spends it.
  await p.getByTestId('roll-attr-strength').click();
  await p.getByTestId('roll-confirm').click();
  const die = p.getByTestId('help-die');
  await die.click();
  await expect(die).toHaveAttribute('data-selected', 'true');
  await die.click();
  await expect(die).toHaveAttribute('data-selected', 'false');
  await die.click();
  await p.getByTestId('help-proceed').click();
  await expect(p.getByTestId('roll-card').last()).toContainText('d8');
  await expect(p.getByTestId('help-track')).toHaveAttribute('data-count', '0');
  await ctx.close();
  await gmCtx.close();
});

test('a Help Die added afterwards to one of the last 5 rolls: the card gets the die and the new total', async ({ browser }) => {
  const name = `Late-${uid()}`;
  const gm = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  // A roll first, with no die yet; then the player gives the character a d6.
  await p.getByTestId('roll-attr-strength').click();
  await p.getByTestId('roll-confirm').click();
  const card = p.getByTestId('roll-card').last();
  await expect(card).toBeVisible();
  const before = Number(await card.getByTestId('roll-total').textContent());
  await p.reload();
  await p.getByTestId('help-add').click();
  await p.getByTestId('help-pick-6').click();
  await expect(p.getByTestId('help-track')).toHaveAttribute('data-count', '1');

  await p.getByTestId('chat-toggle').click().catch(() => {});
  const again = p.getByTestId('roll-card').last();
  await again.getByTestId('roll-help').click();
  await expect(p.getByTestId('retro-help')).toBeVisible();
  await p.getByTestId('retro-help-holder').filter({ hasText: name }).getByTestId('retro-help-die').click();
  await expect(p.getByTestId('retro-help')).toHaveCount(0);
  await expect.poll(async () => Number(await p.getByTestId('roll-card').last().getByTestId('roll-total').textContent())).toBeGreaterThan(before);
  await expect(p.getByTestId('roll-card').last().getByTestId('roll-expression')).toContainText('d6');
  await expect(p.getByTestId('chat-text').last()).toContainText('adds a Help Die (d6');
  await ctx.close();
});
