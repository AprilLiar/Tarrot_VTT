import { test, expect } from '@playwright/test';

const uid = () => Math.random().toString(36).slice(2, 8);

async function create(gm, name, type) {
  await gm.getByTestId('new-character').click();
  await gm.getByLabel('Name').fill(name);
  await gm.getByRole('radio', { name: type, exact: true }).click();
  await gm.getByRole('button', { name: 'Create' }).click();
  await expect(gm.getByRole('dialog')).toBeHidden();
}
async function openGm(browser) {
  const gm = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await gm.goto('/');
  await gm.getByTestId('pick-gm').click();
  return gm;
}

test('Progress: the GM grants points from the Scene page; the player sees only bars with points and the raised number', async ({ browser }) => {
  const name = `Learner-${uid()}`;
  const gm = await openGm(browser);
  await create(gm, name, 'PC');
  const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  await p.goto('/');
  await p.getByTestId('pick-pc').filter({ hasText: name }).click();
  await p.getByTestId('view-progress').click();
  await expect(p.getByTestId('progress-empty')).toBeVisible();

  // The GM sets a size and adds a custom bar on the character's own tab.
  await gm.getByTestId('character-row').filter({ hasText: name }).click();
  await gm.getByTestId('view-progress').click();
  await expect(gm.getByTestId('progress-bar')).toHaveCount(25);
  const bar = gm.locator('[data-key="skills.awareness"]');
  await bar.getByTestId('progress-size').fill('3');
  await bar.getByTestId('progress-size').press('Enter');
  await expect(bar).toHaveAttribute('data-size', '3');
  // Points typed by hand, more than the bar holds: the number goes up and the rest is kept, also when the box then shows what it showed before.
  const defence = gm.locator('[data-key="xDefence.strength"]');
  for (const [typed, value] of [['14', '1'], ['14', '2']]) {
    await defence.getByTestId('progress-points').fill(typed);
    await defence.getByTestId('progress-points').press('Enter');
    await expect(defence.getByTestId('progress-value')).toHaveText(value);
    await expect(defence.getByTestId('progress-points')).toHaveValue('4');
  }
  await defence.getByTestId('progress-points').fill('0');
  await defence.getByTestId('progress-points').press('Enter');
  await expect(defence).toHaveAttribute('data-points', '0');
  await gm.getByTestId('progress-custom-add').click();
  await gm.getByTestId('custom-name').fill('Oath of the Moon');
  await gm.getByTestId('custom-size').fill('2');
  await gm.getByTestId('custom-save').click();
  await expect(gm.getByTestId('progress-custom')).toHaveAttribute('data-points', '0');

  // Grant points from the tab itself: this character only.
  await gm.getByTestId('progress-grant').click();
  await expect(gm.getByTestId('grant-pc')).toHaveCount(0);
  await gm.locator('[data-testid="grant-row"][data-name="Speed"]').getByTestId('grant-more').click();
  await gm.getByTestId('grant-do').click();
  await expect(gm.getByRole('dialog')).toBeHidden();
  await expect(p.getByTestId('progress-bar')).toHaveAttribute('data-key', 'skills.speed');

  // The tool on the Scene page: one character, several values at once.
  await gm.getByTestId('nav-scene').click();
  await gm.getByTestId('gm-tools').click();
  await gm.getByTestId('gm-grant').click();
  await gm.getByTestId('grant-pc').selectOption({ label: name });
  const row = (n) => gm.locator(`[data-testid="grant-row"][data-name="${n}"]`);
  await row('Awareness').getByTestId('grant-points').fill('4');
  await row('Awareness').getByTestId('grant-points').press('Enter');
  await row('Luck').getByTestId('grant-more').click();
  await row('Oath of the Moon').getByTestId('grant-more').click();
  await row('Oath of the Moon').getByTestId('grant-more').click();
  await expect(gm.getByTestId('grant-summary')).toContainText('7');
  await gm.getByTestId('grant-do').click();

  // 4 points on a bar of 3: Awareness goes from 0 to 1 and keeps 1 point.
  await expect(p.getByText('Awareness is now 1!')).toBeVisible();
  await expect(p.getByText('Oath of the Moon is filled!')).toBeVisible();
  await expect(p.getByTestId('progress-bar')).toHaveCount(3);
  await expect(p.locator('[data-key="skills.awareness"]')).toHaveAttribute('data-points', '1');
  await expect(p.locator('[data-key="skills.awareness"]').getByTestId('progress-value')).toHaveText('1');
  await expect(p.getByTestId('progress-custom')).toHaveAttribute('data-full', 'true');
  await expect(p.getByTestId('progress-custom-edit')).toHaveCount(0);
  await expect(row('Oath of the Moon').getByTestId('grant-more')).toBeDisabled();
});

test('Races: an Elf NPC pays for letting blood with Rest Points; an Iarch has its whole Zodiac', async ({ browser }) => {
  const name = `Npc-${uid()}`;
  const gm = await openGm(browser);
  await create(gm, name, 'NPC');
  await gm.getByTestId('character-row').filter({ hasText: name }).click();
  await gm.getByTestId('add-status').click();
  await gm.getByTestId('status-option').filter({ hasText: 'Blood Oxidization' }).first().click();
  await gm.getByRole('dialog').getByRole('button', { name: 'Add status', exact: true }).click();
  await expect(gm.getByTestId('ox-block')).toHaveAttribute('data-ox', '1');
  await expect(gm.getByTestId('ox-bleed-rest')).toHaveCount(0);
  await gm.getByTestId('race-pick').selectOption('elf');
  await gm.getByTestId('ox-bleed-rest').click();
  await expect(gm.getByTestId('ox-block')).toHaveAttribute('data-ox', '0');

  await gm.getByTestId('race-pick').selectOption('iarch');
  await gm.getByTestId('zodiac-crest').click();
  await gm.getByTestId('zodiac-choice-leo').click();
  await expect(gm.getByTestId('zodiac-crest')).toHaveAttribute('data-sign', 'leo');
  await gm.getByTestId('view-arcane').click();
  await gm.getByTestId('arcane-tab-stances').click();
  await gm.getByTestId('stance-sign-leo').click();
  await expect(gm.getByTestId('stance-state')).toContainText('always the last band');
  await expect(gm.getByTestId('stance-use')).toBeVisible();
  await gm.getByTestId('stance-back').click();
  await gm.getByTestId('stance-sign-aries').click();
  await expect(gm.getByTestId('stance-state')).toContainText('Not the Zodiac');
  await expect(gm.getByTestId('stance-use')).toHaveCount(0);
});
