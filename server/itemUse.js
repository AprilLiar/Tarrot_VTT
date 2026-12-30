import * as sheets from './sheet.js';
import * as library from './effectRuntime.js';
import { createJournal } from './journal.js';
import { takeItem, giveItem } from './sheet.js';

// Using an item (the Use button): one use goes, the Effects it carries are put on its user, and the chat says so, as one card with Revert
// (0.2.61, decided: also for an item with no Effects). -> the sheet afterwards
export async function usedItem({ db, effects, emitSheet }, c, itemId) {
  const journal = createJournal();
  let sheet = await journal.update(db, c.id, (s) => sheets.applyList(s, 'items', 'use', { id: itemId }));
  emitSheet(c.id, sheet);
  const item = sheet.items.find((i) => i.id === itemId);
  const rows = [{ key: '{label} {item} ({left} left).', params: { label: { t: 'Uses', c: 'item' }, item: { v: item.name, c: 'item' }, left: item.uses.current } }];
  const cat = item.effects.length ? library.catalog(await library.listGlobal(db), sheet) : [];
  for (const ref of item.effects) {
    const def = cat.find((e) => e.id === ref.id);
    if (def) rows.push(...(await library.giveEffect(db, journal, c.id, def, item.name, emitSheet)).rows);
  }
  if (item.effects.length) sheet = await sheets.getSheet(db, c.id);
  effects.post({ kind: 'effect', title: { key: '{name} uses {item}.', params: { name: c.name, item: { v: item.name, c: 'item' } } }, blocks: [{ name: c.name, rows }], journal });
  return sheet;
}

// An item goes from one sheet to another with the Effects of the giver's own library that it points at (0.2.61): the receiver's library gets
// them, unless it has the same ones already. -> { from, to, item }
export function passItem(from, to, itemId) {
  const taken = takeItem(from, itemId);
  const json = JSON.stringify(taken.item); // a weapon's, an item's or a spell's
  const own = from.effectDefs.filter((d) => json.includes(`"${d.id}"`));
  const next = structuredClone(to);
  for (const def of own) if (!next.effectDefs.some((d) => d.id === def.id)) next.effectDefs.push(structuredClone(def));
  return { from: taken.sheet, to: giveItem(next, taken.item), item: taken.item };
}
