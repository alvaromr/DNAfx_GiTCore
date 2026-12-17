// Reorder plan for the 200 slots of the device: plan[s - 1] is what slot s will hold once the plan is applied:
//   { id }                    the preset that is in slot `id` of the device today
//   { file, preset }          a .phb brought from the repo
//   { empty: true, preset }   an emptied slot
// with copy: true when it is a copy (the original stays where it was). Nothing is written until the plan is applied.
// Pure functions that change the plan they get, or read it; the UI keeps the pending plan (null = no changes).
// presets = the presets read from the device, by slot (p.raw = their bytes).
import { SLOTS } from './catalog.js';
import { encodeRecord } from './codec.js';
/** @import { Preset, ReadPreset } from './codec.js' */
/**
 * @typedef {{ id: number, copy?: boolean, preset?: undefined, file?: undefined, empty?: undefined }} DeviceEntry
 * @typedef {{ preset: Preset, file?: string, empty?: true, copy?: boolean, id?: undefined }} BroughtEntry
 * @typedef {DeviceEntry | BroughtEntry} Entry
 * @typedef {Entry[]} Plan
 * @typedef {'before' | 'after' | 'replace'} Zone
 */

/** @returns {Plan} */
export const newPlan = () => Array.from({ length: SLOTS }, (_, i) => ({ id: i + 1 }));

/** [slot, entry] of every slot that changes. @param {Plan | null} plan */
export function planChanges(plan) {
  /** @type {[number, Entry][]} */
  const changes = [];
  plan?.forEach((e, i) => {
    if (e.preset || e.id !== i + 1) changes.push([i + 1, e]);
  });
  return changes;
}

/**
 * [slot, record] to write for every slot that changes: a preset of the device keeps its bytes, with its new slot.
 * @type {(plan: Plan, presets: ReadPreset[]) => [number, Uint8Array][]}
 */
export const planRecords = (plan, presets) =>
  planChanges(plan).map(([s, e]) => {
    if (e.preset) return [s, encodeRecord(e.preset, s)];
    const record = Uint8Array.from(presets[e.id].raw);
    record[0] = s;
    return [s, record];
  });

/**
 * The favourites once the plan is applied ({ slot: name }): the stars go with their presets, copies included.
 * @type {(plan: Plan, presets: ReadPreset[], isFav: (p: ReadPreset) => boolean) => Record<number, string>}
 */
export const favouritesAfter = (plan, presets, isFav) =>
  Object.fromEntries(
    plan.flatMap((e, i) => {
      const p = !e.preset && presets[e.id];
      return p && isFav(p) ? [[i + 1, p.name.trim()]] : [];
    }),
  );

/** Takes the preset out of slot `from` and inserts it at `to`; the ones in between shift. @param {Plan} plan @param {number} from @param {number} to */
export function movePreset(plan, from, to) {
  const [e] = plan.splice(from - 1, 1);
  plan.splice(to - 1, 0, e);
}

/** Slot `to` gets a copy of slot `from`, which does not change. @param {Plan} plan @param {number} from @param {number} to */
export function copyPreset(plan, from, to) {
  const e = plan[from - 1];
  plan[to - 1] = e.preset ? { ...e, preset: structuredClone(e.preset), copy: true } : { id: e.id, copy: true };
}

// Inserts `entry` at slot `at`: the following ones shift up to the first empty slot, which disappears. With no
// empty slot after `at`, the entry in the last slot is pushed out: it is returned (null otherwise).
/** @param {Plan} plan @param {Entry} entry @param {number} at @param {(e: Entry) => boolean} isEmpty */
export function insertEntry(plan, entry, at, isEmpty) {
  const gap = plan.findIndex((e, i) => i >= at - 1 && isEmpty(e));
  const lost = gap < 0 ? plan[SLOTS - 1] : null;
  plan.splice(gap < 0 ? SLOTS - 1 : gap, 1);
  plan.splice(at - 1, 0, entry);
  return lost;
}

// Dropping on slot s: on its edge (zone 'before' or 'after') inserts there, in its centre ('replace') replaces it.
/** @type {(s: number, zone: Zone) => number} */
const insertionPoint = (s, zone) => (zone === 'after' ? s + 1 : s);
// slot where the preset dragged from `from` ends up (the insertion point moves back one if `from` was before it)
/** @type {(from: number, s: number, zone: Zone) => number} */
export const moveTarget = (from, s, zone) => {
  const at = insertionPoint(s, zone);
  return Math.min(SLOTS, from < at ? at - 1 : at);
};
// slot where something brought from outside the list (a .phb of the repo) is inserted
/** @type {(s: number, zone: Zone) => number} */
export const insertTarget = (s, zone) => Math.min(SLOTS, insertionPoint(s, zone));
