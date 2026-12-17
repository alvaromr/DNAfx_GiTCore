// The routing of the mixer of «Mesa»: what each knob, button and cable lets through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GOOD, toggle, route } from '../src/js/mixer.js';
/** @import { Settings, Control } from '../src/js/mixer.js' */

const FOUR = ['mic1', 'mic2', 'guitar', 'drums'];

test('the recording setup records the four sources and plays them with the track in the headphones', () => {
  const r = route(GOOD);
  assert.deepEqual(r.mix, FOUR);
  assert.deepEqual(r.recorded, FOUR);
  assert.deepEqual(r.stream, [...FOUR, 'track']);
  assert.deepEqual(r.headphones, [...FOUR, 'track']);
  assert.deepEqual([r.track, r.external, r.feedback], [['track'], [], false]);
});

/** @type {[string, Partial<Settings>, string[], string[]][]} name, changes, recorded, headphones */
const CASES = [
  ['without the bridge only the track is heard', { streamIn: 'off' }, FOUR, ['track']],
  ['another device in STREAM IN is heard, not recorded', { streamIn: 'playing' }, FOUR, ['track', 'streamIn']],
  ['STREAM TO MONITOR released plays the mix', { monitor: false }, FOUR, FOUR],
  ['LEVEL 7/8 up lets the track into the mix', { level78: true }, [...FOUR, 'track'], [...FOUR, 'track']],
  [
    'STREAM TO MIX lets the whole USB and RCA stream in',
    { streamIn: 'playing', toMix: true },
    [...FOUR, 'track', 'streamIn'],
    ['track', 'streamIn'],
  ],
  ['MAIN MIX at zero records nothing and feeds no bridge', { main: false }, [], ['track']],
  ['PHONES at zero is silence', { phones: false }, FOUR, []],
  ['a source that does not sound is not there', { mic1: false, track: false }, FOUR.slice(1), FOUR.slice(1)],
  [
    'a microphone needs its GAIN and its LEVEL',
    { gain1: false, level2: false },
    FOUR.slice(2),
    [...FOUR.slice(2), 'track'],
  ],
  [
    'guitar and drums need their LEVEL',
    { level34: false, level56: false },
    FOUR.slice(0, 2),
    [...FOUR.slice(0, 2), 'track'],
  ],
];
for (const [name, changes, recorded, headphones] of CASES) {
  test(name, () => {
    const r = route({ ...GOOD, ...changes });
    assert.deepEqual([r.recorded, r.headphones], [recorded, headphones]);
  });
}

test('STREAM TO MIX with the bridge on is a feedback loop', () => {
  assert.equal(route({ ...GOOD, toMix: true }).feedback, true);
});

test('a press flips a switch, and STREAM IN goes bridged, off, playing and bridged again', () => {
  assert.equal(toggle(GOOD, 'monitor').monitor, false);
  /** @type {Settings} */
  let s = GOOD;
  const seen = [0, 1, 2].map(() => {
    s = toggle(s, /** @type {Control} */ ('streamIn'));
    return s.streamIn;
  });
  assert.deepEqual(seen, ['off', 'playing', 'bridged']);
  assert.equal(GOOD.streamIn, 'bridged'); // the recording setup is never changed
});
