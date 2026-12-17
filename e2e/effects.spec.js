import { test, expect } from '@playwright/test';

const uid = () => Math.random().toString(36).slice(2, 8);

async function createPc(gm, name) {
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: 'PC', exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
}

test('Effects: the GM builds one from parts, puts it on a character, a Basic Action puts on Dodge, and both show on the sheet', async ({ browser }) => {
  const name = `Knight-${uid()}`;
  const effect = `Rage-${uid()}`;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const gm = await ctx.newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  await createPc(gm, name);

  // The general Arcane tab: the shipped Effects and Basic Actions are there, and the GM adds an Effect made of parts.
  await gm.getByTestId('nav-arcane').click();
  await expect(gm.locator('[data-testid="effect-card"][data-name="Full Dodge"]')).toBeVisible();
  await expect(gm.getByTestId('basic-actions')).toHaveCount(0); // the list is closed until its button is tapped
  await gm.getByTestId('basic-actions-toggle').click();
  await expect(gm.locator('[data-testid="basic-action"][data-name="Grapple"]')).toBeVisible();
  // Each one has the icon the Foundry DC20 system gives it; the GM can pick another (or none) in the edit dialog.
  const iconOf = (action) => gm.locator(`[data-testid="basic-action"][data-name="${action}"]`).getByTestId('action-icon');
  await expect(iconOf('Attack')).toHaveAttribute('data-icon', 'sword');
  await expect(iconOf('Move')).toHaveAttribute('data-icon', 'wingfoot');
  await expect(iconOf('Grapple')).toHaveAttribute('data-icon', 'grappled');
  await expect(iconOf('Full Dodge')).toHaveAttribute('data-icon', 'paralysis');
  await gm.locator('[data-testid="basic-action"][data-name="Grapple"]').getByTestId('action-edit').click();
  await gm.getByTestId('action-icon-select').selectOption('lever');
  await gm.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(iconOf('Grapple')).toHaveAttribute('data-icon', 'lever');
  await gm.locator('[data-testid="basic-action"][data-name="Grapple"]').getByTestId('action-edit').click();
  await gm.getByTestId('action-icon-select').selectOption('grappled');
  await gm.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(iconOf('Grapple')).toHaveAttribute('data-icon', 'grappled');
  await gm.getByTestId('add-effect').click();
  await gm.getByTestId('effect-name').fill(effect);
  // Selecting inside the dialog and letting go outside it does not close it (only a clean tap outside does).
  const box = await gm.getByTestId('effect-name').boundingBox();
  await gm.mouse.move(box.x + 5, box.y + box.height / 2);
  await gm.mouse.down();
  await gm.mouse.move(5, 5, { steps: 4 });
  await gm.mouse.up();
  await expect(gm.getByRole('dialog')).toBeVisible();
  await expect(gm.getByTestId('effect-name')).toHaveValue(effect);
  await gm.getByTestId('effect-duration-minute').click();
  await gm.getByTestId('effect-add-part').click(); // a Rolls part (all rolls)
  await gm.getByRole('textbox', { name: 'Advantage (negative: Disadvantage)' }).fill('2');
  await gm.getByTestId('effect-part-type').selectOption('defence');
  await gm.getByTestId('effect-add-part').click();
  await gm.getByRole('textbox', { name: 'Physical Defence' }).fill('3');
  await gm.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  const card = gm.locator(`[data-testid="effect-card"][data-name="${effect}"]`);
  await expect(card).toContainText('All rolls: Advantage 2');
  await expect(card).toContainText('Physical Defence +3');
  await expect(card).toContainText('1 Minute');

  // On the character: put it on, use Dodge, and see both on the sheet.
  await gm.getByTestId('nav-characters').click();
  await gm.getByTestId('character-row').filter({ hasText: name }).click();
  await gm.getByTestId('view-arcane').click();
  await gm.locator(`[data-testid="effect-card"][data-name="${effect}"]`).getByTestId('effect-give').click();
  await gm.getByTestId('basic-actions-toggle').click();
  await gm.locator('[data-testid="basic-action"][data-name="Dodge"]').getByTestId('action-use').click();
  await gm.getByTestId('view-sheet').click();
  await expect(gm.getByTestId('active-effect')).toHaveCount(2);
  await expect(gm.locator(`[data-testid="active-effect"][data-name="${effect}"]`)).toContainText('1 Minute (5 rounds left)');
  await expect(gm.locator('[data-testid="active-effect"][data-name="Dodge"]')).toContainText('Until start of next turn');
  await expect(gm.getByTestId('fx-hint').first()).toContainText('With Effects: 3'); // Physical Defence 0 + 3
  await expect(gm.getByTestId('ap-current')).toBeVisible();

  // An Effect with uses ended by hand: removed from the sheet.
  await gm.locator('[data-testid="active-effect"][data-name="Dodge"]').getByTestId('active-effect-remove').click();
  await expect(gm.getByTestId('active-effect')).toHaveCount(1);
  await ctx.close();
});
