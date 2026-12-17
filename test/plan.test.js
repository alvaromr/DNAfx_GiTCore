import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newPlan,
  planChanges,
  movePreset,
  copyPreset,
  insertEntry,
  moveTarget,
  insertTarget,
  planRecords,
  favouritesAfter,
} from '../src/js/plan.js';
import { EMPTY_PRESET, encodeRecord, blankPreset } from '../src/js/codec.js';
import { RECORD_SIZE } from '../src/js/catalog.js';
/** @import { Plan, Zone } from '../src/js/plan.js' */
/** @import { ReadPreset } from '../src/js/codec.js' */

/** @param {Plan} plan @param {number} from @param {number} to */
const ids = (plan, from, to) => plan.slice(from - 1, to).map(e => e.id);
/** @param {Plan} plan @param {number} from @param {number} slot @param {Zone} zone */
const drop = (plan, from, slot, zone) => {
  movePreset(plan, from, moveTarget(from, slot, zone));
  return plan;
};
/** The 200 presets read from the pedal, by slot: the one in slot id is «P<id>», and every byte of its record is id. */
const readAll = () => {
  /** @type {ReadPreset[]} */
  const presets = [];
  for (let id = 1; id <= 200; id++)
    presets[id] = { ...blankPreset(), id, name: `P${id} `, raw: new Uint8Array(RECORD_SIZE).fill(id) };
  return presets;
};
/** A preset brought from the repo. @param {string} name */
const brought = name => ({ ...blankPreset(), name });

test('a new plan changes nothing', () => {
  assert.deepEqual(planChanges(newPlan()), []);
  assert.deepEqual(planChanges(null), []);
});

test('dropping P005 between P002 and P003 puts it at P003', () => {
  const plan = drop(newPlan(), 5, 2, 'after');
  assert.deepEqual(ids(plan, 1, 6), [1, 2, 5, 3, 4, 6]);
  assert.deepEqual(
    planChanges(plan).map(([s]) => s),
    [3, 4, 5],
  );
});

test('dropping P003 between P007 and P008 puts it at P007', () => {
  const plan = drop(newPlan(), 3, 7, 'after');
  assert.deepEqual(ids(plan, 2, 8), [2, 4, 5, 6, 7, 3, 8]);
});

test('dropping a preset on its own edges changes nothing', () => {
  assert.deepEqual(planChanges(drop(newPlan(), 5, 5, 'before')), []);
  assert.deepEqual(planChanges(drop(newPlan(), 5, 5, 'after')), []);
  assert.deepEqual(planChanges(drop(newPlan(), 5, 4, 'after')), []);
});

test('dropping after the last slot moves to P200', () => {
  assert.equal(moveTarget(5, 200, 'after'), 200);
  assert.equal(insertTarget(200, 'after'), 200);
});

test('copying leaves the original in place', () => {
  const plan = newPlan();
  copyPreset(plan, 5, 9);
  assert.deepEqual(plan[8], { id: 5, copy: true });
  assert.deepEqual(plan[4], { id: 5 });
  assert.deepEqual(
    planChanges(plan).map(([s]) => s),
    [9],
  );
});

test('a copy of a slot brought from the repo copies its preset, which can then change apart', () => {
  const plan = newPlan();
  plan[2] = { file: 'x.phb', preset: brought('X') };
  copyPreset(plan, 3, 8);
  assert.deepEqual(plan[7], { file: 'x.phb', preset: brought('X'), copy: true });
  assert.notEqual(plan[7].preset, plan[2].preset);
});

test('the records to write: a moved preset keeps its bytes with its new slot; a .phb is encoded for its slot', () => {
  const presets = readAll();
  const plan = newPlan();
  movePreset(plan, 5, 3);
  plan[9] = { empty: true, preset: EMPTY_PRESET };
  const records = planRecords(plan, presets);
  assert.deepEqual(
    records.map(([s]) => s),
    [3, 4, 5, 10],
  );
  assert.deepEqual(Array.from(records[0][1]), [3, ...Array(RECORD_SIZE - 1).fill(5)]);
  assert.deepEqual(Array.from(records[3][1]), Array.from(encodeRecord(EMPTY_PRESET, 10)));
  assert.equal(presets[5].raw[0], 5, 'the preset read is not changed');
});

test('the favourites follow their presets, copies too; emptied slots and .phb lose theirs', () => {
  const presets = readAll();
  const plan = newPlan();
  movePreset(plan, 5, 3);
  copyPreset(plan, 3, 8); // P003 now holds P005
  plan[6] = { empty: true, preset: EMPTY_PRESET };
  const favs = new Set([5, 7]);
  assert.deepEqual(
    favouritesAfter(plan, presets, p => favs.has(p.id)),
    { 3: 'P5', 8: 'P5' },
  );
});

test('inserting shifts the next presets up to the first empty slot', () => {
  const plan = newPlan();
  const lost = insertEntry(plan, { file: 'x.phb', preset: brought('X') }, 4, e => e.id === 10);
  assert.equal(lost, null);
  assert.equal(plan.length, 200);
  assert.equal(plan[3].file, 'x.phb');
  assert.deepEqual(ids(plan, 5, 11), [4, 5, 6, 7, 8, 9, 11]);
});

test('inserting with no empty slot pushes out the one in P200', () => {
  const plan = newPlan();
  const lost = insertEntry(plan, { file: 'x.phb', preset: brought('X') }, 4, () => false);
  assert.deepEqual(lost, { id: 200 });
  assert.equal(plan.length, 200);
  assert.equal(plan[199].id, 199);
});
