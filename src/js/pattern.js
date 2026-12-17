// The patterns of the drum box (sequencer.js): one bar of sixteenth notes, a row of steps per sound.

/**
 * The sounds, in the order of the rows, each with its recording in src/drums/ (kit.js synthesizes the one without),
 * its level in the mix and, to saturate it, a drive: the overtones make the kick heard on small speakers.
 */
export const VOICES = Object.freeze([
  { name: 'Bombo', file: 'kick-01', level: 1, drive: 4 },
  { name: 'Caja', file: 'snare-01', level: 0.95 },
  { name: 'Charles', file: 'hihat-closed', level: 0.75 },
  { name: 'Charles abierto', file: 'hihat-open', level: 0.85 },
  { name: 'Palmada', file: null, level: 1 },
  { name: 'Timbal', file: 'tom-01', level: 1.05 },
  // the cymbals go last: a saved pattern names its rows by position
  { name: 'Crash', file: 'crash-01', level: 1.1 },
  { name: 'Ride', file: 'ride-01', level: 0.55 },
]);
export const STEPS = 16;

/** @typedef {boolean[][]} Pattern pattern[sound][step] */

/** @returns {Pattern} */
export const emptyPattern = () => VOICES.map(() => Array(STEPS).fill(false));

/** A saved pattern may predate some sounds. @param {Pattern} pattern @returns {Pattern} */
export const completed = pattern => emptyPattern().map((row, v) => pattern[v] ?? row);

/** @param {Pattern} pattern @param {number} voice @param {number} step @returns {Pattern} */
export const toggleStep = (pattern, voice, step) =>
  pattern.map((row, v) => (v === voice ? row.map((on, s) => (s === step ? !on : on)) : row));

/** A pattern drawn as a row per sound of VOICES, «x» for a filled step. @param {string[]} rows */
const drawn = (...rows) => VOICES.map((_, v) => Array.from({ length: STEPS }, (_, s) => rows[v]?.[s] === 'x'));

const BACKBEAT = '....x.......x...'; // the snare on 2 and 4
const EIGHTHS = 'x.x.x.x.x.x.x.x.';

const OFFBEATS = '..x...x...x...x.'; // every «and»
const CRASH = 'x...............'; // a crash on 1, to open a chorus

/**
 * Ready-made verse (pattern) and chorus: the standard beats of each style, which differ in the kick, the hi-hat and
 * the cymbals. Rows: kick, snare, hi-hat, open hi-hat, clap, tom, crash, ride. The tempos are our choice.
 */
export const STYLES = Object.freeze([
  {
    name: 'Punk',
    bpm: 180,
    pattern: drawn('x.......x.x.....', BACKBEAT, EIGHTHS),
    chorus: drawn('x.......x.x.....', BACKBEAT, '', '', '', '', EIGHTHS),
  },
  {
    name: 'Punk 2',
    bpm: 190,
    pattern: drawn('x.x.....x.x.....', BACKBEAT, EIGHTHS),
    chorus: drawn('x.x.....x.x.....', BACKBEAT, '', EIGHTHS, '', '', CRASH),
  },
  {
    name: 'Rock',
    bpm: 110,
    pattern: drawn('x.......x.......', BACKBEAT, EIGHTHS),
    chorus: drawn('x.......x.x.....', BACKBEAT, '', '', '', '', CRASH, OFFBEATS),
  },
  {
    name: 'Rock 2',
    bpm: 100,
    pattern: drawn('x.......x.x.....', BACKBEAT, 'xxxxxxxxxxxxxxxx'),
    chorus: drawn('x.x.....x.x.....', BACKBEAT, '', EIGHTHS, '', '', CRASH),
  },
  {
    name: 'Ska',
    bpm: 140,
    pattern: drawn('x...x...x...x...', BACKBEAT, 'x.x.x...x.x.x...', '......x.......x.'),
    chorus: drawn('x...x...x...x...', BACKBEAT, '', OFFBEATS, '', '', CRASH),
  },
  {
    name: 'Ska 2',
    bpm: 170,
    pattern: drawn('x.......x.......', BACKBEAT, 'x...x...x...x...', OFFBEATS),
    chorus: drawn('x.......x.......', BACKBEAT, '', OFFBEATS, '', '', CRASH),
  },
]);

/** The sounds of a step. @param {Pattern} pattern @param {number} step */
export const stepSounds = (pattern, step) => VOICES.filter((_, v) => pattern[v][step]);

/** How long a step lasts. @param {number} bpm */
export const stepSeconds = bpm => 60 / bpm / 4;
