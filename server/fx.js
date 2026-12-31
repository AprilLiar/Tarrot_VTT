import { PARTS, armorOn, partDamage } from '../shared/body.js';
import { effectiveMaxHp } from '../shared/effects.js';

// Board animations (see the README): short visual events sent to every screen with a battle view ('battle:fx'). They only animate; the
// state itself still arrives with the stage and the sheets. Kinds:
//   attack  { from: tokenId|null, to: [tokenId], sources: ['stance'|'spell'|'manifestation'] }   one combined strike
//   outcome { tokenId, outcome: 'hit'|'miss'|'crit' }                                              per target of an attack
//   hp      { characterId, loss, tempLoss, heal }                                                 from a sheet's change
//   status  { characterId, key, delta }                                                            a status gained (+) or lost (-)
//   save    { characterId, passed }                                                                a Save made against a status
//   turn    { tokenId, name, script }                                                                      a turn begins
//   doll    { characterId, hits: [{ part, kind, severity, amount, wound }], states }               the damage figure (see dollFx)

export function createFx(io, rooms) {
  const send = (fx) => io.to(rooms.GM_ROOM).to(rooms.VIEW_ROOM).emit('battle:fx', fx);
  const sendGm = (fx) => io.to(rooms.GM_ROOM).emit('battle:fx', fx);
  // Two versions of the same event: the GM's, and everybody else's.
  const sendEach = (gm, others) => {
    sendGm(gm);
    io.to(rooms.VIEW_ROOM).except(rooms.GM_ROOM).emit('battle:fx', others);
  };
  return { send, sendGm, sendEach };
}

// What is remembered of a sheet to compare the next one with.
export function fxSnapshot(sheet) {
  return {
    hp: { ...sheet.hp },
    statuses: { ...sheet.statuses },
    casting: !!sheet.cast,
    body: sheet.body ? structuredClone(sheet.body) : null,
    armored: sheet.body ? PARTS.filter((p) => armorOn(sheet, p).length > 0) : [],
    max: sheet.body ? effectiveMaxHp(sheet) : 0,
  };
}

// The damage figure (0.2.51, see the README): the body parts an HP loss landed on, from comparing two snapshots.
// `how`: what the change knows about it: `hits` [{ part, kind, severity, amount }] (an attack, Burning, Bleeding, a backlash) and/or a
// `kind` for the rest (a cost). A loss nobody described is a plain one ('none', regular). An opened wound joins the hit on its part, or
// comes alone with no amount (its Save came after the hit): the screens then crack the part only while the figure still shows. The HP a
// lower maximum took is on no part, so the token's own number shows it.
// `states`: how the body was before: { [part]: { armored, hurt: 0..1 } }. -> the doll, or null when no part was hit
export function dollFx(characterId, before, after, how = {}) {
  if (!before?.body || !after.body) return null;
  let left = Math.max(0, (before.hp?.current ?? 0) - (after.hp?.current ?? 0));
  const gained = Object.fromEntries(PARTS.map((p) => [p, Math.max(0, partDamage(after.body, p).total - partDamage(before.body, p).total)]));
  const hits = [];
  const add = (hit) => {
    const amount = Math.min(hit.amount, gained[hit.part] ?? 0, left);
    if (amount <= 0) return;
    gained[hit.part] -= amount;
    left -= amount;
    hits.push({ part: hit.part, kind: hit.kind ?? 'none', severity: hit.severity ?? 'regular', amount, wound: false });
  };
  for (const h of how.hits ?? []) add(h);
  for (const p of PARTS) add({ part: p, kind: how.kind, amount: gained[p] });
  const known = new Set((before.body.wounds ?? []).map((w) => w.id));
  for (const w of (after.body.wounds ?? []).filter((x) => !known.has(x.id))) {
    const hit = hits.find((h) => h.part === w.part && !h.wound);
    if (hit) hit.wound = true;
    else hits.push({ part: w.part, kind: 'none', severity: 'regular', amount: 0, wound: true });
  }
  if (!hits.length) return null;
  const states = Object.fromEntries(
    PARTS.map((p) => [p, { armored: before.armored.includes(p), hurt: Math.min(1, (partDamage(before.body, p).total * 2) / Math.max(1, before.max)) }]),
  );
  return { kind: 'doll', characterId, hits, states };
}

// What changed between two sheets of a character, as fx (nothing the first time a sheet is seen).
// `placed`: how much of the HP lost the damage figure shows, so the token need not show that number again.
export function sheetFx(characterId, before, after, placed = 0) {
  if (!before) return [];
  const out = [];
  const hpB = before.hp ?? {};
  const hpA = after.hp ?? {};
  const tempLoss = Math.max(0, (hpB.temp ?? 0) - (hpA.temp ?? 0));
  const loss = Math.max(0, (hpB.current ?? 0) - (hpA.current ?? 0));
  const heal = Math.max(0, (hpA.current ?? 0) - (hpB.current ?? 0));
  if (loss || tempLoss || heal) out.push({ kind: 'hp', characterId, loss, tempLoss, heal, ...(placed ? { placed } : {}) });
  const sB = before.statuses ?? {};
  const sA = after.statuses ?? {};
  for (const key of new Set([...Object.keys(sB), ...Object.keys(sA)])) {
    const delta = (sA[key] ?? 0) - (sB[key] ?? 0);
    if (delta) out.push({ kind: 'status', characterId, key, delta });
  }
  return out;
}
