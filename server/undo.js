// What Rewind does to the chat's cards and to what players are being asked (0.2.61, see the README, "Rewind"): a card made after the step
// is marked Rewound and loses its buttons, the Saves and contests asked since are taken away, and those answered since are asked again.
export function createUndo({ shared, effects, retro, saves, contests, reactions }) {
  const cards = () => shared.chat.history().filter((m) => m.type === 'effects');
  const asked = [
    [shared.saves, saves],
    [shared.contests, contests],
  ];

  // As it is now, kept with a Rewind step.
  const snapshot = () => ({
    status: new Map(cards().map((m) => [m.id, m.status])),
    chain: shared.nextChain ?? 0,
    cardOf: new Map([...retro.chains.values()].map((c) => [c.id, c.messageId])),
    asked: asked.map(([pending]) => [...pending.values()]),
    apTurns: new Map(shared.apTurns ?? []),
  });

  // Goes back to a snapshot (the sheets have been put back already).
  async function restore(snap) {
    const plain = new Set(); // cards that stay, without what the GM could change on them
    for (const c of [...retro.chains.values()]) {
      const fresh = Number(c.id.slice(1)) > snap.chain;
      if (!fresh && snap.cardOf.get(c.id) === c.messageId) continue;
      for (const p of c.prompts.values()) if (p.state === 'waiting') p.cancel();
      retro.chains.delete(c.id);
      if (!fresh) plain.add(snap.cardOf.get(c.id));
    }
    for (const m of cards()) {
      const was = snap.status.get(m.id);
      if (was == null) {
        effects.store.delete(m.id);
        if (m.status === 'applied') update(m, { status: 'rewound', editable: false, reversible: false });
      } else if (was !== m.status || plain.has(m.id)) update(m, { status: was, ...(plain.has(m.id) ? { editable: false } : {}) });
    }
    shared.apTurns = new Map(snap.apTurns);
    reactions?.clear();
    for (const [i, [pending, who]] of asked.entries()) {
      const before = snap.asked[i];
      for (const req of [...pending.values()]) if (!before.includes(req)) who.cancel(req);
      for (const req of before) {
        if (pending.has(req.id)) continue;
        if (req.prompt) Object.assign(req.prompt, { state: 'waiting', child: null, back: false });
        await who.ask(req).catch(() => {}); // its character may be gone
      }
    }
  }
  const update = (m, patch) => shared.chat.send(shared.chat.update(m.id, patch), 'chat:updated');

  return { snapshot, restore };
}
