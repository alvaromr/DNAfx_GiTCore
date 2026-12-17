import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeRecord, EMPTY_PRESET } from '../src/js/codec.js';
import { factoryRecords, emptyRecord } from './page.js';
import {
  presetSummary,
  gainCategory,
  originCategory,
  makeFactory,
  similarity,
  similarCategory,
  paletteColor,
  blockCategory,
} from '../src/js/analysis.js';

const records = factoryRecords().filter(Boolean);
const factory = makeFactory(records);
const presets = records.map(raw => Object.assign(decodeRecord(raw), { raw }));
/** A factory preset, by name. @param {string} name */
const preset = name => {
  const p = presets.find(p => p.name.trim() === name);
  assert.ok(p, `no factory preset is named ${name}`);
  return p;
};
/** A factory preset with its gain turned up: a preset that no longer matches the factory copy. @param {string} name */
const retouched = (name, newName = name) => {
  const p = decodeRecord(preset(name).raw); // without raw: compared by its encoding
  p.modules[2].v[0] = (p.modules[2].v[0] + 1) % 100; // AMP GAIN
  return Object.assign(p, { name: newName });
};

test('presetSummary names the amp and the drive pedal', () => {
  assert.equal(presetSummary(preset('MARKV AND OD')), 'MARKV CL · BLACK RAT');
  assert.equal(presetSummary(EMPTY_PRESET), '');
});

test('estimated gain of known presets', () => {
  assert.equal(gainCategory(preset('BLACKNIGHT'))[0], 'Distorsión');
  assert.equal(gainCategory(preset('UK OD'))[0], 'Crunch');
  assert.equal(gainCategory(preset('Tape'))[0], 'Limpio');
  assert.equal(gainCategory(preset('EXP GAIN'))[0], 'Alta ganancia');
  assert.equal(gainCategory(preset('BALLAD'))[0], 'Acústico');
  assert.equal(gainCategory(EMPTY_PRESET)[0], 'Sin ampli');
  assert.equal(gainCategory(preset('US Clean'))[0], 'Limpio'); // clean amp with GAIN 71
});

test('origin against the factory backup', () => {
  assert.equal(originCategory(preset('US Clean'), factory)[0], 'De fábrica');
  assert.equal(originCategory(retouched('US Clean'), factory)[0], 'Fábrica retocado');
  assert.equal(originCategory(retouched('US Clean', 'Mio'), factory)[0], 'Tuyo');
  assert.equal(originCategory(decodeRecord(emptyRecord()), factory)[0], 'Vacío');
  assert.equal(originCategory(preset('US Clean'), null)[0], 'Sin copia de fábrica');
});

test('similarity: 100 with itself, high for two high-gain presets, low against an acoustic one', () => {
  assert.equal(Math.round(similarity(preset('BLACKNIGHT'), preset('BLACKNIGHT'))), 100);
  assert.ok(similarity(preset('BLACKNIGHT'), preset('Shake')) >= 80);
  assert.ok(similarity(preset('BLACKNIGHT'), preset('BALLAD')) < 45);
  assert.deepEqual(similarCategory(preset('BLACKNIGHT'), preset('BLACKNIGHT')).slice(0, 1), ['Muy parecido']);
});

test('palette colours repeat darker after the first 8', () => {
  assert.equal(paletteColor(0), 'var(--cat-blue)');
  assert.equal(paletteColor(8), 'color-mix(in srgb, var(--cat-blue) 55%, #000)');
  assert.equal(paletteColor(16), 'color-mix(in srgb, var(--cat-blue) 55%, #fff)');
  assert.equal(paletteColor(24), 'var(--cat-blue)');
});

test('a model the catalog does not have is shown as «?»', () => {
  const p = structuredClone(EMPTY_PRESET);
  Object.assign(p.modules[2], { on: 1, type: 99 });
  Object.assign(p.modules[1], { on: 1, type: 99 });
  assert.equal(presetSummary(p), '? · ?');
  assert.deepEqual(blockCategory(2, p), ['?', null]);
  assert.deepEqual(blockCategory(0, p), ['apagado', 'var(--cat-grey)']);
  // an unknown amp with GAIN 50 (crunch) and an unknown pedal (taken as an overdrive): one level more
  assert.equal(gainCategory(p)[0], 'Distorsión');
});
