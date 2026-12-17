import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  hex,
  crc16,
  frame,
  decodeRecord,
  encodeRecord,
  EMPTY_PRESET,
  recordName,
  nameError,
  phbToPreset,
  presetToPhb,
  makeBackup,
  parseBackup,
  reencodesExactly,
  changedSlots,
} from '../src/js/codec.js';
import { REPO, FIXTURES, repoPhbFiles, emptyRecord } from './page.js';
/** @import { Phb, ReadPreset } from '../src/js/codec.js' */

/** @param {URL} url */
const readJson = url => JSON.parse(readFileSync(url, 'utf8'));
/** The factory backup, as the dashboard writes a backup. */
const factoryBackup = () => readJson(new URL('src/factory/dnafx-backup-de-fabrica.json', REPO));
/** A record as the dashboard keeps it once read: decoded, with its bytes. @param {Uint8Array} raw */
const read = raw => /** @type {ReadPreset} */ (Object.assign(decodeRecord(raw), { raw })); // its id is its 1st byte
/** The .phb of the fixtures: exported by the official editor from factory presets. */
const phbFiles = repoPhbFiles().map(f => new URL(`presets/${f}`, FIXTURES));

test('frame() builds the frames seen on the wire, CRC included', () => {
  assert.equal(hex(frame(0x8c)), 'aa 55 01 00 8c 98 cb');
  assert.equal(hex(frame(0x8c, [0x01])), 'aa 55 02 00 8c 01 5c 43');
  assert.equal(hex(frame(0x0c, [0, 0, 0, 0x0a, 0x78, 0])), 'aa 55 07 00 0c 00 00 00 0a 78 00 5a 0e');
});

test('crc16 of a received frame matches its trailing bytes', () => {
  const f = [0xaa, 0x55, 0x03, 0x00, 0x34, 0x04, 0x00, 0xc4, 0x8c];
  assert.equal(crc16(f.slice(2, 7)), 0xc48c);
});

test('the 200 records of the factory backup re-encode byte for byte', () => {
  const records = parseBackup(factoryBackup());
  assert.equal(records.filter(Boolean).length, 200);
  for (const [id, raw] of records.entries()) {
    if (!raw) continue;
    assert.equal(hex(encodeRecord(decodeRecord(raw), id)), hex(raw), `P${id}`);
  }
});

test('EMPTY_PRESET is the empty preset stored by the device', () => {
  const empty = emptyRecord();
  assert.equal(recordName(empty).trim(), 'Empty');
  assert.equal(hex(encodeRecord(EMPTY_PRESET, empty[0])), hex(empty));
});

test('a .phb of the official editor survives .phb → preset → .phb', () => {
  assert.ok(phbFiles.length > 0);
  for (const file of phbFiles) {
    const { preset } = phbToPreset(readJson(file));
    const again = phbToPreset(JSON.parse(presetToPhb(preset))).preset;
    assert.deepEqual(again, preset, file.pathname);
  }
});

test('a .phb of the official editor for the HB80 is read without warnings, with a valid name', () => {
  for (const file of phbFiles) {
    const j = readJson(file);
    assert.deepEqual(phbToPreset(j).warnings, [], file.pathname); // every block, existing models, no ignored parameters
    assert.equal(nameError(j.fileInfo.preset_name), null, file.pathname);
  }
});

test('presetToPhb escapes slashes like the official editor', () => {
  assert.match(presetToPhb(EMPTY_PRESET), /"DS\\\/OD"/);
});

test('makeBackup writes the factory backup again, and parseBackup reads it back', () => {
  const j = factoryBackup();
  const presets = parseBackup(j).map(raw => raw && read(raw));
  for (const [slot, p] of presets.entries()) if (p) assert.equal(p.id, slot); // makeBackup takes the slot from p.id
  assert.deepEqual(makeBackup(presets).presets, j.presets);
  const compact = makeBackup(presets, { compact: true });
  assert.deepEqual(Object.keys(compact.presets?.[0] ?? {}), ['id', 'record']);
  assert.deepEqual(parseBackup(compact), parseBackup(j));
});

test('parseBackup rejects incomplete or inconsistent backups', () => {
  const ok = factoryBackup();
  assert.throws(() => parseBackup({ presets: ok.presets.slice(1) }), /199 presets/);
  const bad = structuredClone(ok);
  bad.presets[0].id = 2;
  assert.throws(() => parseBackup(bad), /no válido/);
});

test('nameError follows the device rules', () => {
  assert.equal(nameError('Blues Crunch 2'), null);
  assert.ok(nameError(''));
  assert.ok(nameError('Ñu'));
  assert.ok(nameError('a_b'));
  assert.ok(nameError('fifteen chars!!'));
});

/**
 * A block of a .phb. TYPE and Data may hold what a .phb should not (a text where a number goes): the code copes.
 * @param {unknown} TYPE
 * @param {Record<string, unknown>} [Data]
 */
const block = (TYPE, SWITCH = 1, Data = {}) =>
  /** @type {NonNullable<Phb['effectModule']>[string]} */ ({ TYPE, SWITCH, Data });
/** A .phb with the 9 blocks, all off. @returns {Phb & { effectModule: NonNullable<Phb['effectModule']> }} */
const fullPhb = () => ({
  fileInfo: { device: 'HB80', preset_name: 'Test' },
  effectModule: Object.fromEntries(
    ['FX/COMP', 'DS/OD', 'AMP', 'CAB', 'NS GATE', 'EQ', 'MOD', 'DELAY', 'REVERB'].map(m => [m, block(0, 0)]),
  ),
});

test('phbToPreset refuses a model the HB80 does not have, and warns about an empty user slot', () => {
  for (const type of [80, -1, 1.5, '3']) {
    const j = fullPhb();
    j.effectModule.AMP = block(type);
    assert.throws(() => phbToPreset(j), { message: `AMP TYPE ${type} no existe en la HB80` });
  }
  const j = fullPhb();
  j.effectModule.CAB = block(30);
  assert.deepEqual(phbToPreset(j).warnings, ['CAB TYPE 30 es un slot de usuario vacío']);
});

test('phbToPreset keeps every value within what the device accepts, and says what it changed', () => {
  const j = fullPhb();
  j.effectModule.AMP = block(0, 2, { GAIN: 150, BASS: -3, MID: 49.6, TREBLE: 'x' });
  j.effectModule.EQ = block(0, 1, { '100Hz': 40, '250Hz': 0 }); // stored 0–32, as in the .phb
  j.effectModule.DELAY = block(0, 1, { TIME: 3000 }); // 40–2500 ms on the device, 0–2460 in the .phb
  j.effectModule.CAB = block(0, 1, { MIC: 12 });
  j.Exp = { MODULE_CTRL: 9, PARA_CTRL: 61, FUN_SWITCH: 2, VOL_SWITCH: 1, VOL_MIN: -1, VOL_MAX: 150 };
  const { preset, warnings } = phbToPreset(j);
  assert.deepEqual(warnings, [
    'AMP SWITCH 2 fuera de rango: 1',
    'AMP GAIN 150 fuera de rango: 100',
    'AMP BASS -3 fuera de rango: 0',
    'AMP MID 49.6 fuera de rango: 50',
    'AMP TREBLE x fuera de rango: 0',
    'CAB MIC 12 fuera de rango: 9',
    'EQ 100Hz 40 fuera de rango: 32',
    'DELAY TIME 3000 fuera de rango: 2460',
    'EXP MODULE_CTRL 9 fuera de rango: 8',
    'EXP PARA_CTRL 61 fuera de rango: 60',
    'EXP FUN_SWITCH 2 fuera de rango: 1',
    'EXP VOL_MIN -1 fuera de rango: 0',
    'EXP VOL_MAX 150 fuera de rango: 100',
  ]);
  assert.deepEqual(preset.modules[2].v, [100, 0, 50, 0, 0, 0]);
  assert.equal(preset.modules[5].v[0], 32);
  assert.equal(preset.modules[7].v[2], 2500);
  assert.deepEqual(preset.exp, {
    MODULE_CTRL: 8,
    PARA_CTRL: 60,
    FUN_SWITCH: 1,
    VOL_SWITCH: 1,
    VOL_MIN: 0,
    VOL_MAX: 100,
  });
});

test('phbToPreset ignores unknown parameters, and warns only when the block is on', () => {
  const j = fullPhb();
  j.effectModule.AMP = block(0, 1, { GAIN: 40, WOBBLE: 3 });
  j.effectModule['DS/OD'] = block(0, 0, { WOBBLE: 3 });
  j.effectModule.REVERB = { TYPE: 0, SWITCH: 1 }; // no Data: the defaults stay
  const { preset, warnings } = phbToPreset(j);
  assert.deepEqual(warnings, ['AMP: WOBBLE ignorado']);
  assert.equal(preset.modules[2].v[0], 40);
  assert.deepEqual(preset.modules[8].v, [0, 0, 0, 0]);
});

test('phbToPreset reads the HB100 FEEDBACK key and the DELAY TIME offset of the .phb', () => {
  const j = fullPhb();
  j.effectModule.DELAY = block(0, 1, { FEEDBACK: 30, TIME: 460 });
  const { preset } = phbToPreset(j);
  assert.equal(preset.modules[7].v[1], 30);
  assert.equal(preset.modules[7].v[2], 500);
  assert.match(presetToPhb(preset), /"TIME": 460/);
});

test('phbToPreset of a .phb without fileInfo or Exp: no name and the default expression pedal', () => {
  const { effectModule } = fullPhb();
  const { preset, warnings } = phbToPreset({ effectModule });
  assert.equal(preset.name, '');
  assert.deepEqual(warnings, []);
  assert.deepEqual(preset.exp, {
    MODULE_CTRL: 0,
    PARA_CTRL: 1,
    FUN_SWITCH: 0,
    VOL_SWITCH: 0,
    VOL_MIN: 0,
    VOL_MAX: 100,
  });
});

test('makeBackup encodes a preset that has no bytes read from the pedal', () => {
  const p = { ...structuredClone(EMPTY_PRESET), id: 4 };
  assert.equal(makeBackup([p]).presets?.[0].record, hex(encodeRecord(EMPTY_PRESET, 4)));
});

test('reencodesExactly: true for every record read, false when the record holds what a preset cannot show', () => {
  const records = parseBackup(factoryBackup());
  assert.ok(records.filter(Boolean).every(raw => reencodesExactly(read(raw))));
  const odd = Uint8Array.from(records[3]);
  odd[2] = 0; // a NUL inside the name hides the rest of it
  assert.equal(reencodesExactly(read(odd)), false);
});

test('changedSlots: the slots of a backup that differ from the presets read, or were not read', () => {
  const records = parseBackup(factoryBackup());
  const presets = records.map(raw => raw && { raw });
  assert.deepEqual(changedSlots(records, presets), []);
  presets[7] = { raw: encodeRecord(EMPTY_PRESET, 7) };
  delete presets[150];
  assert.deepEqual(changedSlots(records, presets), [7, 150]);
});

test('parseBackup rejects a record with a byte that is not two hex digits', () => {
  const ok = factoryBackup();
  for (const bad of ['zz', '1ff', '0', '']) {
    const j = structuredClone(ok);
    const bytes = j.presets[3].record.split(' ');
    bytes[20] = bad;
    j.presets[3].record = bytes.join(' ');
    assert.throws(() => parseBackup(j), /registro 4 no válido/, bad);
  }
});

test('parseBackup of something without presets says it has none', () => {
  assert.throws(() => parseBackup({}), /tiene 0 presets, no 200/);
});
