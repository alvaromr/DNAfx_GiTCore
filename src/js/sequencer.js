// «Ritmos» tab, the drum box: a grid of steps the user fills (pattern.js), played in a loop by the computer with
// the sounds of kit.js, either the part shown or the song (song.js), block after block. It is not the pedal's drum
// machine (rhythm.js), which only plays its own rhythms.
import { VOICES, STEPS, STYLES, emptyPattern, toggleStep, stepSounds, stepSeconds } from './pattern.js';
import { BPM_MIN, BPM_MAX } from './catalog.js';
import { $, el, load, save, log, errorMessage, must } from './ui.js';
import { PARTS, box, change, follow, onChange, loadBox } from './drumbox.js';
import { initSong, markBlock } from './song.js';
import { createKit } from './kit.js';
/** @import { Part } from './drumbox.js' */

const TICK_MS = 25;
const AHEAD = 0.1; // seconds scheduled before they sound, so that a late timer does not break the beat
const FIRST = 0.05; // from the press to the first step

/** @type {HTMLButtonElement[]} */
let partButtons = [];
/** @type {HTMLButtonElement[]} */
let styleButtons = [];
/** @type {AudioContext | null} made on the first play: a browser only lets a press start audio */
let audio = null;
/** @type {Awaited<ReturnType<typeof createKit>> | undefined} set once its recordings are loaded */
let kit;
/** @type {ReturnType<typeof setInterval> | undefined} set while playing */
let timer;
let step = 0;
/** @type {number | null} when the next step sounds; null until the first one is scheduled */
let when = null;
let block = 0,
  barOfBlock = 0; // where in the song
/** @typedef {{ step: number, when: number, part: Part, block: number }} Scheduled block -1: not playing the song */
/** @type {Scheduled[]} scheduled and not yet shown */
let queue = [];
/** @type {HTMLButtonElement[][]} cells[sound][step] */
let cells = [];

/** Marks the column of the step that sounds, or none. @param {number} column */
function showColumn(column) {
  for (const row of cells) for (const [s, cell] of row.entries()) cell.classList.toggle('now', s === column);
}

/** Shows what starts to sound: its column and, playing the song, its block and part. @param {Scheduled} s */
function show(s) {
  showColumn(s.step);
  markBlock(s.block);
  // the part follows the song at the start of each bar
  if (s.block >= 0 && s.step === 0 && s.part !== box.part) {
    follow(s.part);
    render();
  }
}

/** The block of the song to schedule, or -1 when it is the part shown that loops. */
const songBlock = () => (box.chain && box.song.length ? block % box.song.length : -1);

function advanceSong() {
  const at = songBlock();
  if (at < 0 || ++barOfBlock < box.song[at].bars) return;
  barOfBlock = 0;
  block = at + 1;
}

/** @param {AudioContext} ctx */
function tick(ctx) {
  if (!kit) return; // the recordings are still loading
  when ??= ctx.currentTime + FIRST;
  while (when < ctx.currentTime + AHEAD) {
    const at = songBlock();
    const part = at < 0 ? box.part : box.song[at].part;
    for (const voice of stepSounds(box[part], step)) kit(voice, when);
    queue.push({ step, when, part, block: at });
    when += stepSeconds(box.bpm);
    step = (step + 1) % STEPS;
    if (step === 0) advanceSong();
  }
  while (queue.length && queue[0].when <= ctx.currentTime) show(must(queue.shift()));
}

function stop() {
  clearInterval(timer);
  timer = undefined;
  queue = [];
  showColumn(-1);
  markBlock(-1);
  $('seq-play').textContent = '▶ Reproducir';
}

function start() {
  if (!audio) {
    audio = new AudioContext();
    createKit(audio, (voice, err) =>
      log('!', `No se puede cargar el sonido de «${voice.name}»: ${errorMessage(err)}`),
    ).then(loaded => {
      kit = loaded;
    });
  }
  const ctx = audio;
  ctx.resume().catch(err => {
    stop();
    log('!', `No se puede reproducir la caja de ritmos: ${errorMessage(err)}`);
  });
  step = block = barOfBlock = 0;
  when = null;
  timer = setInterval(() => tick(ctx), TICK_MS);
  $('seq-play').textContent = '■ Parar';
}

function render() {
  for (const [v, row] of cells.entries())
    for (const [s, cell] of row.entries()) cell.setAttribute('aria-pressed', String(box[box.part][v][s]));
  for (const [i, [part]] of PARTS.entries()) partButtons[i].setAttribute('aria-pressed', String(part === box.part));
  $('seq-bpm').value = String(box.bpm);
  // a style stays selected while what it set is as it left it
  for (const [i, style] of STYLES.entries())
    styleButtons[i].setAttribute(
      'aria-pressed',
      String(
        style.bpm === box.bpm &&
          JSON.stringify(style.pattern) === JSON.stringify(box.pattern) &&
          JSON.stringify(style.chorus) === JSON.stringify(box.chorus),
      ),
    );
}

export function initSequencer() {
  loadBox(load, save);
  /** @param {string} name @param {() => void} press */
  const button = (name, press) => {
    const b = Object.assign(el('button', '', name), { type: 'button' });
    b.addEventListener('click', press);
    return b;
  };
  partButtons = PARTS.map(([part, name]) => button(name, () => change({ part })));
  $('seq-parts').replaceChildren(...partButtons);
  styleButtons = STYLES.map(({ name, ...style }) => button(name, () => change(style)));
  $('seq-styles').replaceChildren(...styleButtons);
  cells = VOICES.map((voice, v) =>
    Array.from({ length: STEPS }, (_, s) => {
      const cell = Object.assign(el('button', s % 4 ? '' : 'beat'), { type: 'button' });
      cell.setAttribute('aria-label', `${voice.name}, paso ${s + 1}`);
      cell.addEventListener('click', () => change({ [box.part]: toggleStep(box[box.part], v, s) }));
      return cell;
    }),
  );
  $('seq-grid').replaceChildren(
    ...VOICES.map((voice, v) => {
      const row = el('div', 'seq-row');
      row.append(el('span', '', voice.name), ...cells[v]);
      return row;
    }),
  );
  $('seq-play').addEventListener('click', () => (timer === undefined ? start() : stop()));
  $('seq-clear').addEventListener('click', () => change({ [box.part]: emptyPattern() }));
  const bpm = $('seq-bpm');
  bpm.addEventListener('change', () =>
    change({ bpm: Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(+bpm.value || box.bpm))) }),
  );
  onChange(render);
  initSong();
  render();
}
