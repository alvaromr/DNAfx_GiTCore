// «Ritmos» tab: the drum machine and metronome of the pedal (its RHYTHM button). A global setting, not stored in
// the presets.
import { state } from './state.js';
import { RHYTHM_STYLES, METRO_STYLES, BPM_MIN, BPM_MAX } from './catalog.js';
import { sendRhythm } from './device.js';
import { $, el, log, setTip, must } from './ui.js';
/** @import { Rhythm } from './state.js' */

// [title, first style]; the rhythms come in groups of 5 or 10, as in the firmware
/** @type {[title: string, first: number][]} */
const RHYTHM_GROUPS = [
  ['Básicos (corcheas y semicorcheas)', 0],
  ['Rock', 10],
  ['Funk y soul', 20],
  ['Jazz', 25],
  ['Blues y country', 30],
  ['Latinos', 35],
];
/** @param {Rhythm} r */
const rhythmName = r => (r.mode ? METRO_STYLES : RHYTHM_STYLES)[r.style] ?? `estilo ${r.style}`;
/** @param {number} v */
const clampBpm = v => Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(v)));
const styleByMode = [0, 0]; // switching mode goes back to the last style chosen in that mode
/** @type {ReturnType<typeof setTimeout> | undefined} */
let sendTimer;
/** @type {number[]} */
let taps = [];
// the controls of the tab work only once the pedal has reported the drum machine (renderRhythm enables them)
const rhythm = () => must(state.rhythm);
/** @param {HTMLElement} parent */
const childrenOf = parent => /** @type {HTMLElement[]} */ ([...parent.children]);

function buildRhythmPanel() {
  /** @param {number} mode @param {number} i @param {string} name */
  const styleButton = (mode, i, name) => {
    const b = Object.assign(el('button', '', name), { type: 'button' });
    b.dataset.mode = String(mode);
    b.dataset.style = String(i);
    setTip(b, `${name}: púlsalo para que suene en la pedalera; otra vez, para pararlo.`);
    b.addEventListener('click', () => {
      // clicking a style plays it; clicking the one playing stops it
      const r = rhythm();
      if (r.sw && r.mode === mode && r.style === i) setRhythm({ sw: 0 });
      else setRhythm({ sw: 1, mode, style: i });
    });
    return b;
  };
  /** @param {string} title @param {number} mode @param {string[]} names */
  const section = (title, mode, names, first = 0) => {
    const s = el('section');
    s.dataset.mode = String(mode);
    const grid = el('div', 'rh-grid');
    grid.append(...names.map((n, k) => styleButton(mode, first + k, n)));
    s.append(el('h3', '', title), grid);
    return s;
  };
  $('rh-styles').replaceChildren(
    ...RHYTHM_GROUPS.map(([title, first], g) =>
      section(title, 0, RHYTHM_STYLES.slice(first, RHYTHM_GROUPS[g + 1]?.[1]), first),
    ),
    section('Metrónomo', 1, METRO_STYLES),
  );
}

export function renderRhythm() {
  const r = state.rhythm,
    ready = !!(state.device && r);
  /** @type {NodeListOf<HTMLButtonElement | HTMLInputElement>} */
  const controls = document.querySelectorAll('#rh-bar button, #rh-bar input, #rh-styles button'); // not the drum box
  for (const control of controls) control.disabled = !ready;
  $('rh-notice').textContent = !state.device
    ? 'Conecta la pedalera para usar la batería.'
    : !r
      ? 'Leyendo la batería…'
      : '';
  if (!r) return;
  $('rh-now').textContent = `${r.sw ? '♪' : '■'} ${rhythmName(r)} · ${r.bpm} BPM`;
  $('rh-now').classList.toggle('playing', !!r.sw);
  $('rh-play').textContent = r.sw ? '■ Parar' : '▶ Reproducir';
  for (const b of childrenOf($('rh-modes'))) b.setAttribute('aria-pressed', String(Number(b.dataset.mode) === r.mode));
  $('rh-bpm').value = $('rh-bpm-num').value = String(r.bpm);
  $('rh-vol').value = String(r.vol);
  $('rh-vol-out').textContent = String(r.vol);
  for (const s of childrenOf($('rh-styles'))) s.hidden = Number(s.dataset.mode) !== r.mode;
  for (const b of $('rh-styles').querySelectorAll('button')) {
    const selected = Number(b.dataset.mode) === r.mode && Number(b.dataset.style) === r.style;
    b.setAttribute('aria-pressed', String(selected));
    b.classList.toggle('playing', selected && !!r.sw);
  }
}

/** Changes what is asked and sends the whole state (grouped, so that moving a slider does not flood the device). @param {Partial<Rhythm>} patch */
function setRhythm(patch) {
  if (!state.device || !state.rhythm) return;
  Object.assign(state.rhythm, patch);
  styleByMode[state.rhythm.mode] = state.rhythm.style;
  renderRhythm();
  clearTimeout(sendTimer);
  sendTimer = setTimeout(() => sendRhythm(rhythm()).catch(err => log('!', err.message)), 60);
}

/** Rhythm state reported by the device, when asked or when changed on it. @param {Uint8Array} payload */
export function onRhythmReport([sw, mode, style, vol, lo, hi]) {
  state.rhythm = { sw, mode, style, vol, bpm: lo | (hi << 8) };
  styleByMode[mode] = style;
  renderRhythm();
}

export function initRhythm() {
  buildRhythmPanel();
  $('rh-play').addEventListener('click', () => setRhythm({ sw: rhythm().sw ? 0 : 1 }));
  for (const b of childrenOf($('rh-modes')))
    b.addEventListener('click', () => {
      const mode = Number(b.dataset.mode);
      if (mode !== rhythm().mode) setRhythm({ mode, style: styleByMode[mode] });
    });
  const bpm = $('rh-bpm'),
    bpmNum = $('rh-bpm-num'),
    vol = $('rh-vol');
  bpm.addEventListener('input', () => setRhythm({ bpm: clampBpm(+bpm.value) }));
  bpmNum.addEventListener('change', () => setRhythm({ bpm: clampBpm(+bpmNum.value || rhythm().bpm) }));
  vol.addEventListener('input', () => setRhythm({ vol: +vol.value }));
  $('rh-tap').addEventListener('click', () => {
    // average of the last taps (up to 4) less than 2.5 s apart
    const now = performance.now();
    taps = [...taps.filter(t => now - t < 2500), now].slice(-4);
    if (taps.length > 1) setRhythm({ bpm: clampBpm((60000 * (taps.length - 1)) / (taps[taps.length - 1] - taps[0])) });
  });
  renderRhythm();
}
