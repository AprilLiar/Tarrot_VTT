// For the tests of attacks (applied at once, changed on their card; server/retro.js). `server` is the running test server.
const cards = (server) => server.shared.chat.history().filter((m) => m.type === 'effects');

// What the GM's Change window gets for the newest attack card: { card: its message id, ...the attack }. Asked for when it is awaited, so it
// can be made before the attack is rolled.
export const attackMenu = (server, g) => ({
  then: (resolve, reject) =>
    (async () => {
      const card = cards(server).filter((m) => m.kind === 'attack' && m.status !== 'replaced').at(-1);
      const r = await g.call('effects:edit', { messageId: card.id });
      return { card: card.id, ...r.menu };
    })().then(resolve, reject),
});

// The GM changes the card `menu` came from. -> the answer
export const change = (g, menu, p) => g.call('effects:change', { messageId: menu.card, ...p });

// The d20 the attack behind a card rolled becomes `natural` (everything else stays), as if it had come out like that. `menu`
// becomes the card made again.
export async function fixNatural(server, g, menu, natural) {
  const c = [...server.shared.retroChains.values()].find((x) => x.messageId === menu.card);
  const roll = c.gm.rolled();
  const flags = natural === 20 ? ['critical'] : natural === 1 ? ['critical_failure'] : [];
  Object.assign(roll, { total: roll.total - roll.natural + natural, natural, dice: [natural], flags });
  // On the tape too, for a Help Die added afterwards (it rolls the attack again with the same dice).
  if (c.rollTape?.saved.attack) c.rollTape.saved.attack = c.rollTape.saved.attack.map(() => natural);
  await change(g, menu, {});
  return Object.assign(menu, await attackMenu(server, g));
}
