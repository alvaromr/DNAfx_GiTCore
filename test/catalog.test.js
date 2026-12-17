import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAT,
  MODS,
  EXP_PARAMS,
  EXP_BLOCK_START,
  expParamsOf,
  RHYTHM_STYLES,
  METRO_STYLES,
  paramSet,
  displayValue,
} from '../src/js/catalog.js';
import { HELP, helpFor } from '../src/js/help.js';

test('every parameter slot fits in the values of its block', () => {
  for (const [mod, n] of MODS) {
    for (const set of CAT[mod].sets) for (const [name, slot] of set) assert.ok(slot < n, `${mod} ${name}`);
    for (const ref of CAT[mod].ref ?? []) assert.ok(CAT[mod].sets[ref], `${mod} ref ${ref}`);
  }
});

test('every model has its help text', () => {
  for (const [mod] of MODS) assert.equal(HELP.models[mod].length, CAT[mod].models.length, mod);
  for (const [mod] of MODS) assert.ok(HELP.modules[mod], mod);
});

test('the expression pedal list matches the factory presets', () => {
  assert.equal(EXP_PARAMS.length, 61);
  assert.equal(EXP_BLOCK_START.length, MODS.length + 1);
  assert.deepEqual(expParamsOf(0)[0], [0, 'POSITION']); // EXP WAH
  assert.deepEqual(expParamsOf(2)[0], [13, 'GAIN']); // EXP GAIN
  assert.equal(EXP_PARAMS[51], 'LEVEL'); // DELAY LEVEL
  assert.equal(expParamsOf(7)[0][0], 51);
});

test('drum machine: 40 rhythms and 10 metronomes, PUNK is 16', () => {
  assert.equal(RHYTHM_STYLES.length, 40);
  assert.equal(METRO_STYLES.length, 10);
  assert.equal(RHYTHM_STYLES.indexOf('PUNK'), 16);
});

test('displayValue applies offsets and option names', () => {
  const eq = { on: 1, type: 0, v: [16] };
  assert.equal(displayValue(eq, paramSet('EQ', 0)[0]), 0);
  const cab = { on: 1, type: 0, v: [3, 0] };
  assert.equal(displayValue(cab, paramSet('CAB', 0)[0]), '6L6');
  assert.equal(displayValue({ on: 1, type: 0, v: [9] }, paramSet('CAB', 0)[0]), 9); // an option the catalog does not have: its number
});

test('a model past the end of a block uses the parameters of its first model', () => {
  assert.equal(paramSet('FX/COMP', 99), CAT['FX/COMP'].sets[0]);
  assert.equal(paramSet('DS/OD', 99), CAT['DS/OD'].sets[0]);
});

test('helpFor takes the help of the model first, then the one of the block, or nothing', () => {
  assert.equal(helpFor('FX/COMP', 'TOUCH WAH', 'ATTACK'), HELP.params['FX/COMP/TOUCH WAH/ATTACK']);
  assert.equal(helpFor('FX/COMP', 'YELLOW COMP', 'ATTACK'), HELP.params['FX/COMP/ATTACK']);
  assert.equal(helpFor('FX/COMP', 'YELLOW COMP', 'NOPE'), '');
});
