import { AsyncLocalStorage } from 'node:async_hooks';

// The tape (see the README, "Help Dice afterwards"): while an action that rolls dice runs "on a tape", every random number it draws
// is written down under a label saying what it was for ("save:12:bleeding", "stab:<spell id>"). Running the same action again on
// that tape gives back the same numbers for the same labels, so the action can be redone with one roll changed (a Help Die added to
// it afterwards) and everything else coming out exactly as it did. A label asked for more numbers than were written down (a hit that
// now opens a wound) gets fresh ones. Off a tape nothing changes: numbers are drawn as always.
//
// A tape: { saved: { label: [n] }, out: { label: [n] }, pos: { label: i }, label, extra: { rollKey: [term] }, rolls: { label: i },
//           chain: the card being made (server/retro.js), or null }

const als = new AsyncLocalStorage();

const current = () => als.getStore() ?? null;

// A random number: from the tape when there is one (written down or replayed), otherwise `fresh()`.
export function draw(fresh) {
  const t = current();
  if (!t) return fresh();
  const label = t.label || 'misc';
  const i = t.pos[label] ?? 0;
  t.pos[label] = i + 1;
  const saved = t.saved[label];
  const v = saved && i < saved.length ? saved[i] : fresh();
  (t.out[label] ??= []).push(v);
  return v;
}

// Runs `fn` with `part` added to the label (labels nest: "hit:7/save:12:wound"). Works for async functions too, as long as the
// caller does not run two of them at once on the same tape.
export function under(part, fn) {
  const t = current();
  if (!t) return fn();
  const prev = t.label;
  t.label = prev ? `${prev}/${part}` : part;
  let res;
  try {
    res = fn();
  } catch (err) {
    t.label = prev;
    throw err;
  }
  if (res && typeof res.then === 'function') {
    return res.finally(() => {
      t.label = prev;
    });
  }
  t.label = prev;
  return res;
}

// The key of the next roll made under the current label ("stab:abc#0"), and the Help Dice added to it afterwards.
export function nextRoll() {
  const t = current();
  if (!t) return { key: null, extra: [] };
  const label = t.label || 'misc';
  const n = t.rolls[label] ?? 0;
  t.rolls[label] = n + 1;
  const key = `${label}#${n}`;
  return { key, extra: t.extra[key] ?? [] };
}

// Where the code is on the tape: { chain, label }, or null off a tape. For what belongs to a card under a label (the Saves it asks for).
export function here() {
  const t = current();
  return t ? { chain: t.chain, label: t.label || 'misc' } : null;
}

// Runs `fn` on a tape. `prev` is what an earlier run left ({ saved, extra }) or nothing for a first run.
// -> { result, tape: { saved, extra } } to keep for the next run.
export async function onTape(prev, fn, { chain = null } = {}) {
  const t = { saved: prev?.saved ?? {}, out: {}, pos: {}, label: '', extra: prev?.extra ?? {}, rolls: {}, chain };
  const result = await als.run(t, fn);
  // Numbers written down earlier but not used this time stay on the tape (a later redo may need them again).
  const saved = { ...t.saved };
  for (const [label, list] of Object.entries(t.out)) saved[label] = [...list, ...(t.saved[label] ?? []).slice(list.length)];
  return { result, tape: { saved, extra: t.extra } };
}

// Whether code is running on a tape (rolls made then belong to the card being made).
export const onTapeNow = () => current() != null;
