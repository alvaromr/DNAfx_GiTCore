// The patterns of the drum box: which steps of a bar each sound plays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  VOICES,
  STEPS,
  STYLES,
  completed,
  emptyPattern,
  toggleStep,
  stepSounds,
  stepSeconds,
} from '../src/js/pattern.js';

test('an empty pattern is one bar of silence for every sound', () => {
  const p = emptyPattern();
  assert.equal(STEPS, 16);
  assert.deepEqual(
    p.map(row => row.length),
    VOICES.map(() => STEPS),
  );
  assert.deepEqual(stepSounds(p, 0), []);
});

test('toggling a step puts it and takes it out, without changing the pattern given', () => {
  const empty = emptyPattern();
  const one = toggleStep(toggleStep(empty, 0, 4), 2, 4);
  assert.deepEqual(stepSounds(one, 4), [VOICES[0], VOICES[2]]);
  assert.deepEqual(stepSounds(toggleStep(one, 0, 4), 4), [VOICES[2]]);
  assert.deepEqual(stepSounds(empty, 4), []);
});

/** The steps a sound fills in a part. @param {boolean[][]} part @param {string} name */
const filled = (part, name) =>
  Array.from({ length: STEPS }, (_, s) => s).filter(s => stepSounds(part, s).some(v => v.name === name));

/** @param {string} name */
const style = name => {
  const found = STYLES.find(s => s.name === name);
  assert.ok(found, name);
  return found;
};

test('there are two styles of punk, of rock and of ska, each unlike the others', () => {
  assert.deepEqual(
    STYLES.map(s => s.name),
    ['Punk', 'Punk 2', 'Rock', 'Rock 2', 'Ska', 'Ska 2'],
  );
  assert.equal(new Set(STYLES.map(s => JSON.stringify([s.pattern, s.chorus]))).size, STYLES.length);
});

test('every style has the snare on 2 and 4, in the verse and in the chorus', () => {
  for (const { pattern, chorus } of STYLES)
    for (const part of [pattern, chorus]) assert.deepEqual(filled(part, 'Caja'), [4, 12]);
});

test('ska plays its hi-hat open on the «and»: the first one only on 2 and 4, the second on every one', () => {
  assert.deepEqual(filled(style('Ska').pattern, 'Charles abierto'), [6, 14]);
  assert.deepEqual(filled(style('Ska 2').pattern, 'Charles abierto'), [2, 6, 10, 14]);
  assert.deepEqual(filled(style('Ska').pattern, 'Bombo'), [0, 4, 8, 12]);
});

test('each chorus opens up with cymbals, which the verses leave out', () => {
  assert.deepEqual(filled(style('Punk').chorus, 'Crash'), [0, 2, 4, 6, 8, 10, 12, 14]);
  for (const name of ['Punk 2', 'Rock', 'Rock 2', 'Ska', 'Ska 2'])
    assert.deepEqual(filled(style(name).chorus, 'Crash'), [0]);
  assert.equal(filled(style('Rock').chorus, 'Ride').length, 4);
  for (const { pattern } of STYLES) assert.deepEqual(filled(pattern, 'Crash'), []);
});

test('a pattern with fewer rows than there are sounds is completed with silence', () => {
  const old = emptyPattern().slice(0, 6);
  old[0][0] = true;
  assert.deepEqual(completed(old), toggleStep(emptyPattern(), 0, 0));
});

test('a step is a sixteenth note', () => {
  assert.equal(stepSeconds(120), 0.125);
  assert.equal(stepSeconds(60), 0.25);
});
