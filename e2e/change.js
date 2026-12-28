import { expect } from '@playwright/test';

// The GM opens the Change window of the newest attack card that stands (an attack is applied at once; server/retro.js). -> the window
export async function openChange(gm) {
  const cards = gm.locator('[data-testid="effects-card"][data-kind="attack"][data-status="applied"]');
  if (!(await gm.getByTestId('chat-panel').isVisible())) await gm.getByTestId('chat-toggle').click();
  await cards.last().getByTestId('effects-edit').click();
  const card = gm.getByTestId('attack-card');
  await expect(card).toBeVisible();
  return card;
}
// Applies it and waits for the window to go; the chat closes again.
export async function applyChange(gm) {
  await gm.getByTestId('attack-apply').click();
  await expect(gm.getByTestId('attack-card')).toHaveCount(0);
  await gm.getByTestId('chat-toggle').click();
}
