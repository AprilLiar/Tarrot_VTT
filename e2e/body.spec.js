import { test, expect } from '@playwright/test';

const uid = () => Math.random().toString(36).slice(2, 8);

async function setup(browser) {
  const name = `Knight-${uid()}`;
  const gmCtx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const gm = await gmCtx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'PC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  return { name, gm, gmCtx, p, ctx };
}

async function addItem(page, name, fill) {
  await page.getByTestId('add-item').click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await fill();
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

const item = (page, name) => page.getByTestId('item').filter({ has: page.locator(`[data-testid="item-name"]:text-is("${name}")`) });
const part = (page, p) => page.locator(`[data-testid="body-part"][data-part="${p}"]`);

test('equipment: a breastplate is worn with its armor, a two-handed sword is held in both hands, a taken slot refuses, and a weapon must be held', async ({ browser }) => {
  const { gmCtx, p, ctx } = await setup(browser);

  // The figure is there, with its six parts.
  await expect(p.getByTestId('body-figure')).toBeVisible();
  await expect(p.getByTestId('body-part')).toHaveCount(6);

  // A breastplate: worn on the Chest, Physical armor 3, Mental 1.
  await addItem(p, 'Breastplate', async () => {
    await p.getByTestId('equip-mode').selectOption('worn');
    await p.getByTestId('equip-part-chest').check();
    await p.getByTestId('item-armor').check();
    await p.getByTestId('armor-physical').fill('3');
    await p.getByTestId('armor-mental').fill('1');
  });
  await item(p, 'Breastplate').getByTestId('item-name').click();
  await item(p, 'Breastplate').getByTestId('item-equip').click();
  await expect(item(p, 'Breastplate').getByTestId('item-equipped')).toHaveAttribute('data-parts', 'chest');
  await expect(part(p, 'chest')).toHaveAttribute('data-armored', 'true');
  await part(p, 'chest').click();
  await expect(p.getByTestId('part-armor')).toHaveAttribute('data-physical', '3');
  await expect(p.getByTestId('part-armor')).toHaveAttribute('data-mental', '1');
  await expect(p.getByTestId('part-details').getByTestId('part-item')).toContainText('Breastplate');

  // A second chest piece cannot go on while the breastplate is worn.
  await addItem(p, 'Robe', async () => {
    await p.getByTestId('equip-mode').selectOption('worn');
    await p.getByTestId('equip-part-chest').check();
  });
  await item(p, 'Robe').getByTestId('item-name').click();
  await item(p, 'Robe').getByTestId('item-equip').click();
  await expect(p.getByRole('status').filter({ hasText: 'Take off Breastplate first.' })).toBeVisible();

  // A two-handed sword: a weapon, held in both hands.
  await addItem(p, 'Greatsword', async () => {
    await p.getByTestId('item-weapon').check();
    await p.getByTestId('equip-hands-2').click();
  });
  // Not held yet: greyed out in the Arcane tab.
  await p.getByTestId('view-arcane').click();
  const option = p.getByTestId('weapon-option').filter({ hasText: 'Greatsword' });
  await expect(option).toBeDisabled();
  await expect(option.getByTestId('weapon-held')).toHaveText('Not held');
  await p.getByTestId('view-sheet').click();
  await item(p, 'Greatsword').getByTestId('item-name').click();
  await item(p, 'Greatsword').getByTestId('item-equip').click();
  await expect(item(p, 'Greatsword').getByTestId('item-equipped')).toHaveAttribute('data-parts', 'left_hand right_hand');
  // Both hands now show a badge by the palm: they hold something.
  await expect(p.locator('[data-testid="body-figure"] [data-testid="body-part-gear"][data-held="true"]')).toHaveCount(2);
  await part(p, 'right_hand').click();
  await expect(p.getByTestId('part-details')).toContainText('Greatsword');
  await p.getByTestId('view-arcane').click();
  await expect(option).toBeEnabled();
  await option.click();
  await expect(p.getByTestId('arcane-chosen')).toHaveText('Greatsword');

  await ctx.close();
  await gmCtx.close();
});

test('items have uses only when asked: no counter or Use without them; the switch adds them', async ({ browser }) => {
  const { gmCtx, p, ctx } = await setup(browser);
  await addItem(p, 'Rope', async () => {
    await expect(p.getByTestId('item-has-uses')).not.toBeChecked();
    await expect(p.getByTestId('item-max-uses')).toHaveCount(0);
  });
  await expect(item(p, 'Rope').getByTestId('item-uses')).toHaveCount(0);
  await item(p, 'Rope').getByTestId('item-name').click();
  await expect(item(p, 'Rope').getByTestId('use-item')).toHaveCount(0);

  await addItem(p, 'Potion', async () => {
    await p.getByTestId('item-has-uses').check();
    await p.getByTestId('item-max-uses').fill('3');
  });
  await expect(item(p, 'Potion').getByTestId('item-uses')).toHaveText('3/3');
  await item(p, 'Potion').getByTestId('item-name').click();
  await item(p, 'Potion').getByTestId('use-item').click();
  await expect(item(p, 'Potion').getByTestId('item-uses')).toHaveText('2/3');
  await ctx.close();
  await gmCtx.close();
});
