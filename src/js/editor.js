// «Mandos» tab: the desk with the 9 blocks of the preset being edited (plus the expression pedal), live editing,
// undo/redo and writing the preset to its slot.
import { state } from './state.js';
import { CAT, MODS, paramSet, isChoice, EXP_PARAMS, EXP_BLOCK_START, expParamsOf } from './catalog.js';
import { hex, blankPreset, encodeRecord, decodeModule, nameError, phbToPreset, presetToPhb } from './codec.js';
import { HELP, helpFor } from './help.js';
import { sendPreset, sendModule, writeRecord } from './device.js';
import { fetchRepoPhb } from './repo.js';
import {
  $,
  el,
  slotLabel,
  log,
  notice,
  download,
  confirmNotice,
  CONFIRM_MS,
  setTip,
  withTip,
  load,
  save,
  must,
  closest,
  errorMessage,
} from './ui.js';
/** @import { Preset, ReadPreset, Phb } from './codec.js' */
/** @import { Module, Param, ExpKey } from './catalog.js' */

/**
 * What the desk asks of the views that import it (the lists, the session and «Comparar»), handed over by app.js:
 * importing them back would make a cycle.
 * @typedef {object} EditorLinks
 * @property {() => void} renderDeviceList
 * @property {() => void} renderPlanBar
 * @property {() => void} revealCurrent
 * @property {(id: number, name: string) => void} renameFavorite
 * @property {() => void} updateRestoreButton
 * @property {(id: number, preset: ReadPreset) => void} storeWritten
 * @property {() => void} renderCompare
 */
/** @type {EditorLinks} */
let links;

// ---------- Selecting and loading presets ----------
// delay: with the arrow keys on the grid the desk changes at once, but only the last preset is sent to the device
// (holding a key does not send one preset per repeat)
/** @type {ReturnType<typeof setTimeout> | undefined} */
let presetSendTimer;
/** @type {number | null} */
let prevId = null; // the slot selected before the current one: Space goes back to it
/** @param {number} id */
export async function selectPreset(id, fromDevice = false, delay = 0) {
  if (!fromDevice) clearTimeout(presetSendTimer);
  putOnDesk(id, fromDevice);
  renderEditor();
  links.revealCurrent(); // when the change comes from the device (VALUE knob), the list follows the active preset
  // if no presets are read yet, the read in progress ends on the device's preset (syncCurrent)
  if (!state.device || fromDevice) return;
  if (delay) presetSendTimer = setTimeout(() => sendPreset(id), delay);
  else await sendPreset(id);
}

/** @param {number} id @param {boolean} fromDevice */
function putOnDesk(id, fromDevice) {
  if (id !== state.current.id && state.current.id != null) prevId = state.current.id;
  const p = state.presets[id];
  // without presets read there is no slot, so live mode does not send a block full of zeros
  state.current = p ? structuredClone(p) : { ...blankPreset(), id: fromDevice ? null : id };
}

/** Onto the selected slot, without writing it. @param {Preset} preset @param {string} source @param {string[]} [warnings] */
export function loadPreset(preset, source, warnings = []) {
  preset.id = state.current.id;
  state.current = preset;
  renderEditor();
  liveSendAll(); // with «En vivo» it already sounds on the device
  notice(
    `${source} cargado${warnings.length ? ` — ${warnings.join('; ')}` : ''}.` +
      (preset.id != null ? ` Para que quede en la pedalera, pulsa «Guardar en ${slotLabel(preset.id)}».` : ''),
    warnings.length > 0,
  );
}

/** @param {Phb} j @param {string} source */
export function loadPhb(j, source) {
  let loaded;
  try {
    loaded = phbToPreset(j);
  } catch (err) {
    return notice(`${source} no se carga: ${errorMessage(err)}.`, true); // a model the HB80 does not have
  }
  loadPreset(loaded.preset, source, loaded.warnings);
}

/** @param {string} file */
export const loadRepoPreset = async file => loadPhb(await fetchRepoPhb(file), file);

/** @param {Preset} p */
export const exportPhb = p =>
  download(`${(p.name.trim() || 'Preset').replace(/[^A-Za-z0-9 -]/g, '')}.phb`, presetToPhb(p));

// ---------- Live editing ----------
/** @type {Set<number>} */
const livePending = new Set();
/** @type {ReturnType<typeof setTimeout> | null} */
let liveTimer = null;
/** @param {number} i */
export function liveSend(i) {
  if (!state.device || !$('live').checked || state.current.id == null) return;
  livePending.add(i);
  if (liveTimer) return; // fader moves are grouped: about 25 sends per second at most
  liveTimer = setTimeout(() => {
    liveTimer = null;
    for (const k of livePending) sendModule(k, state.current.modules[k]).catch(err => log('!', err.message));
    livePending.clear();
  }, 40);
}
export const liveSendAll = () => {
  for (let i = 0; i < MODS.length; i++) liveSend(i);
};

/** Block i changed with the device's own controls. @param {number} i @param {Uint8Array} payload */
export function applyModuleFromDevice(i, payload) {
  const n = MODS[i][1];
  if (payload.length !== 4 + 2 * n) return false;
  decodeModule(new DataView(payload.buffer, payload.byteOffset, payload.byteLength), 0, state.current.modules[i], n);
  $('chain').children[i]?.replaceWith(moduleCard(MODS[i][0], state.current.modules[i], i));
  noteEdit(); // it can be undone too
  updateWriteButton();
  return true;
}

// The device's active preset on the desk, with its 9 blocks as the device plays them now (STATE_RX: after the active
// slot and the menu page), unsaved changes included; they are where the history starts. Rendered once, with those
// blocks. False if that slot was not read: the desk has no slot.
/** @param {Uint8Array} payload */
export function selectFromDevice(payload) {
  putOnDesk(payload[0], true);
  const read = state.current.id != null;
  if (read) {
    const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
    let o = 2;
    MODS.forEach(([, n], i) => {
      o = decodeModule(dv, o, state.current.modules[i], n);
    });
    histReset();
  }
  renderEditor();
  links.revealCurrent();
  return read;
}

// After a write to the desk's slot: the desk takes what is now saved there
export function reloadCurrent() {
  state.current = structuredClone(state.presets[must(state.current.id)]);
}
// What is saved in the desk's slot, if it has one and it was read
export const savedPreset = () => (state.current.id == null ? undefined : state.presets[state.current.id]);

// ---------- Writing to the slot ----------
// the desk differs, byte for byte, from what is stored in that slot
const isDirty = () =>
  state.current.id != null && hex(encodeRecord(state.current, state.current.id)) !== hex(savedPreset()?.raw ?? []);

// Every action button depends on the device, the desk and the pending changes: they are all refreshed together
export function updateWriteButton() {
  links.updateRestoreButton();
  links.renderPlanBar();
  updateHistoryButtons();
  const btn = $('btn-write');
  delete btn.dataset.armed;
  btn.textContent = state.current.id == null ? 'Guardar en slot' : `Guardar en ${slotLabel(state.current.id)}`;
  const id = state.current.id;
  const dirty = isDirty();
  btn.disabled = !(state.device && state.formatOk && dirty); // writing only makes sense if something changed
  btn.title =
    state.device && !state.formatOk
      ? 'Formato binario no verificado'
      : id != null && !dirty
        ? 'Sin cambios: es idéntico a lo que ya está guardado en ese hueco'
        : '';
}

/** @type {ReturnType<typeof setTimeout> | undefined} */
let armTimer;
async function writeCurrent() {
  // first click asks for confirmation, second one writes; the button is enabled only when the desk has a slot
  const btn = $('btn-write');
  const id = must(state.current.id);
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.textContent = `Confirmar: sobrescribir ${slotLabel(id)}`;
    confirmNotice('Se va a grabar 1 preset en la pedalera.', [
      [id, state.presets[id]?.name, state.current.name, 'con lo que ves en la mesa'],
    ]);
    armTimer = setTimeout(() => {
      updateWriteButton();
      notice('');
    }, CONFIRM_MS);
    return;
  }
  clearTimeout(armTimer);
  const err = nameError(state.current.name);
  if (err) {
    updateWriteButton();
    return notice(err, true);
  }
  const record = encodeRecord(state.current, id);
  if (!(await writeRecord(id, record))) {
    updateWriteButton();
    return notice(`La pedalera no confirmó el guardado de ${slotLabel(id)}. Relee los presets para comprobarlo.`, true);
  }
  links.storeWritten(id, { ...structuredClone(state.current), id, raw: record });
  links.renameFavorite(id, state.current.name); // still a favourite after a rename
  updateWriteButton(); // nothing left to save or to revert
  links.renderDeviceList();
  notice(`${slotLabel(id)} guardado en la pedalera.`);
}

// ---------- Undo, redo and revert ----------
// One step per pause in the editing (400 ms without changes). The history belongs to the loaded preset: it starts
// again when another preset is loaded (state.current becomes another object). Undo changes the preset in place and
// sends it live.
/**
 * of = the preset the history belongs to; undo and redo = snapshots (snap); last = the snapshot of the last step;
 * timer = the pause that ends the step being edited
 * @type {{ of: Preset | null, undo: string[], redo: string[], last: string, timer?: ReturnType<typeof setTimeout> }}
 */
const hist = { of: null, undo: [], redo: [], last: '' };
/** @param {Preset} p */
const snap = p => JSON.stringify({ name: p.name, modules: p.modules, exp: p.exp });
function histReset() {
  clearTimeout(hist.timer);
  Object.assign(hist, { of: state.current, undo: [], redo: [], last: snap(state.current), timer: undefined });
}
function noteEdit() {
  // after every change on the desk or on the device
  clearTimeout(hist.timer);
  hist.timer = setTimeout(commitEdit, 400);
}
function commitEdit() {
  clearTimeout(hist.timer);
  hist.timer = undefined;
  const now = snap(state.current);
  if (now !== hist.last) {
    hist.undo.push(hist.last);
    hist.redo = [];
    hist.last = now;
  }
  updateHistoryButtons();
}
/** @param {string} s */
function applySnap(s) {
  Object.assign(state.current, JSON.parse(s));
  hist.last = s;
  renderEditor();
  liveSendAll();
}
function undoEdit() {
  commitEdit();
  if (!hist.undo.length) return;
  hist.redo.push(hist.last);
  applySnap(must(hist.undo.pop()));
}
function redoEdit() {
  commitEdit();
  if (!hist.redo.length) return;
  hist.undo.push(hist.last);
  applySnap(must(hist.redo.pop()));
}
function revertToSaved() {
  // back to what is stored on the device; one more step, so it can be undone
  const saved = savedPreset();
  if (!saved) return;
  commitEdit();
  hist.undo.push(hist.last);
  hist.redo = [];
  applySnap(snap(saved));
  notice(`${slotLabel(state.current.id)}: restaurado a lo guardado en la pedalera (puedes deshacerlo).`);
}
function updateHistoryButtons() {
  $('btn-undo').disabled = !(hist.undo.length || hist.timer);
  $('btn-redo').disabled = !hist.redo.length;
  $('btn-revert').disabled = !(savedPreset() && isDirty());
}

// ---------- The desk ----------
export function renderEditor() {
  if (hist.of !== state.current) histReset(); // another preset on the desk: new history
  const p = state.current;
  $('display').textContent = slotLabel(p.id);
  $('name').value = p.name;
  $('chain').replaceChildren(
    ...MODS.map(([mod], i) => moduleCard(mod, p.modules[i], i)),
    ...(expVisible ? [expCard()] : []),
  );
  updateWriteButton();
  links.renderDeviceList();
}

// Width of a block: proportional to the most faders among its models (+2 with selects), so that it does not change
// with the model; the same in «Mandos» and «Comparar»
/** @param {string} mod */
export const moduleUnits = mod =>
  Math.max(...CAT[mod].sets.map(s => s.filter(p => !isChoice(p)).length)) +
  (CAT[mod].sets.some(s => s.some(isChoice)) ? 2 : 0);
/** @param {string} mod @param {number} t */
export const modelLabel = (mod, t) => `${String(t).padStart(2, '0')} ${CAT[mod].models[t] ?? '(no existe)'}`; // as in the select

/** @param {string} mod @param {Module} m @param {number} index */
function moduleCard(mod, m, index) {
  const changed = () => {
    liveSend(index);
    noteEdit();
    updateWriteButton();
  };
  const card = el('section', m.on ? 'module' : 'module off');
  card.setAttribute('aria-label', mod);
  const led = Object.assign(el('button', 'led'), { type: 'button' });
  const h3 = el('h3', '', mod);
  const header = el('header');
  header.append(led, h3);
  const select = el('select', 'model');
  const info = el('p', 'model-info');
  const choices = el('div', 'choices');
  const faders = el('div', 'faders');
  const row = el('div', 'row');
  row.append(choices, faders);
  card.append(header, select, info, row);
  card.style.setProperty('--n', String(moduleUnits(mod)));
  led.setAttribute('aria-pressed', String(!!m.on));
  led.setAttribute('aria-label', `${mod} encendido`);
  setTip(led, `Enciende o apaga el bloque ${mod}. Apagado, la señal pasa sin efecto.`);
  led.addEventListener('click', () => {
    m.on = m.on ? 0 : 1;
    led.setAttribute('aria-pressed', String(!!m.on));
    card.classList.toggle('off', !m.on);
    changed();
  });
  setTip(h3, HELP.modules[mod], card);
  select.setAttribute('aria-label', `${mod} modelo`);
  select.append(...CAT[mod].models.map((_, t) => new Option(modelLabel(mod, t), String(t))));
  if (m.type >= CAT[mod].models.length) select.add(new Option(`${m.type} (no existe)`, String(m.type)));
  select.value = String(m.type);
  const renderParams = () => {
    const text = HELP.models[mod][m.type] ?? 'Modelo que no existe en el Core (¿preset de otra pedalera?).';
    info.textContent = text;
    setTip(info, text, select);
    const set = paramSet(mod, m.type);
    choices.replaceChildren(...set.filter(isChoice).map(prm => control(mod, m, prm, changed)));
    faders.replaceChildren(...set.filter(p => !isChoice(p)).map(prm => control(mod, m, prm, changed)));
  };
  select.addEventListener('change', () => {
    m.type = +select.value;
    renderParams();
    changed();
  });
  renderParams();
  return card;
}

/** @param {string} mod @param {Module} m @param {Param} prm @param {() => void} changed */
function control(mod, m, prm, changed) {
  const [label, slot, lo, hi, extra] = prm;
  const help = helpFor(mod, CAT[mod].models[m.type], label);
  if (Array.isArray(extra))
    return choiceControl(
      label,
      extra.map((opt, i) => /** @type {[number, string]} */ ([i, opt])),
      m.v[slot],
      v => {
        m.v[slot] = v;
        changed();
      },
      help,
    );
  return faderControl(
    `${mod} ${label}`,
    label,
    lo,
    hi,
    m.v[slot] + extra,
    v => {
      m.v[slot] = v - extra;
      changed();
    },
    help,
  );
}

const uniqueId = () => `p${Math.random().toString(36).slice(2)}`;

/**
 * A select with its label.
 * @param {string} label @param {[value: number, text: string][]} options @param {number} value
 * @param {(v: number) => void} onChange @param {string} help
 */
function choiceControl(label, options, value, onChange, help) {
  const row = el('div', 'choice');
  const lab = Object.assign(el('label', '', label), { htmlFor: uniqueId() });
  const select = Object.assign(el('select'), { id: lab.htmlFor });
  select.append(...options.map(([v, text]) => new Option(text, String(v))));
  select.value = String(value);
  select.addEventListener('change', () => onChange(+select.value));
  row.append(lab, select);
  setTip(row, help, select);
  return row;
}

/**
 * A mixing-desk fader: native vertical range (arrows, Page Up/Down, Home/End) with an editable reading on top.
 * @param {string} name @param {string} label @param {number} lo @param {number} hi @param {number} value
 * @param {(v: number) => void} onChange @param {string} help
 */
function faderControl(name, label, lo, hi, value, onChange, help) {
  const lab = Object.assign(el('label', '', label), { htmlFor: uniqueId() });
  const strip = el('div', lo < 0 ? 'fader bipolar' : 'fader');
  const rail = el('div', 'rail');
  const range = Object.assign(el('input'), { type: 'range', id: lab.htmlFor });
  const num = Object.assign(el('input'), { type: 'number' });
  num.setAttribute('aria-label', `${name} valor`);
  for (const input of [range, num]) Object.assign(input, { min: lo, max: hi, step: 1, value });
  /** @param {number} v */
  const set = v => {
    const val = Math.round(Math.min(hi, Math.max(lo, v)));
    range.value = num.value = String(val);
    onChange(val);
  };
  range.addEventListener('input', () => set(+range.value));
  num.addEventListener('change', () => set(+num.value));
  rail.append(range);
  strip.append(num, rail, lab);
  setTip(strip, help, range);
  return strip;
}

// ---------- Expression pedal (EXP jack, manual 6.2) ----------
// Stored in each preset (the last 12 bytes of the record). No live command is known: it is written with the preset.
/** @type {Record<ExpKey, string>} */
export const EXP_HELP = {
  FUN_SWITCH: 'FUNCTION: el pedal mueve el parámetro elegido abajo (p. ej. la POSITION de un wah o la GAIN del ampli).',
  MODULE_CTRL: 'Bloque cuyo parámetro mueve el pedal en modo FUNCTION.',
  PARA_CTRL: 'Parámetro que mueve el pedal en modo FUNCTION. La lista es la del menú FUNCTION de la pedalera.',
  VOL_SWITCH: 'EXP VOL: el pedal hace de pedal de volumen, entre VOL MIN y VOL MAX.',
  VOL_MIN: 'Volumen con el pedal de volumen del todo atrás (0–100).',
  VOL_MAX: 'Volumen con el pedal de volumen del todo adelante (0–100).',
};
/** @type {Record<ExpKey, string>} */
export const EXP_LABELS = {
  FUN_SWITCH: 'FUNCTION',
  MODULE_CTRL: 'BLOQUE',
  PARA_CTRL: 'PARÁMETRO',
  VOL_SWITCH: 'EXP VOL',
  VOL_MIN: 'VOL MIN',
  VOL_MAX: 'VOL MAX',
};
/** Text of an expression pedal choice (the VOL MIN and VOL MAX faders show their number). @param {ExpKey} k @param {number} v */
export const expText = (k, v) =>
  k.endsWith('SWITCH') ? (v ? 'sí' : 'no') : k === 'MODULE_CTRL' ? (MODS[v]?.[0] ?? v) : (EXP_PARAMS[v] ?? v);
export const EXP_NOTE =
  'Solo sirve si conectas un pedal de expresión a la toma EXP. Se guarda con el preset («Guardar en…»): no suena en vivo.';

// The block can be hidden («Pedal de expresión» checkboxes in «Mandos» and «Comparar»); a preference of this browser
const EXP_KEY = 'dnafx-exp'; // 0 = hidden
export let expVisible = true; // read by initEditor
/** @type {() => NodeListOf<HTMLInputElement>} */
const expToggles = () => document.querySelectorAll('.exp-toggle');
/** @param {boolean} visible */
function setExpVisible(visible) {
  expVisible = visible;
  save(EXP_KEY, visible ? 1 : 0);
  expToggles().forEach(c => {
    c.checked = visible;
  });
  renderEditor();
  if (!$('panel-compare').hidden) links.renderCompare();
}

function expCard() {
  const x = state.current.exp;
  const card = el('section', 'module exp-module');
  card.setAttribute('aria-label', 'Pedal de expresión');
  const header = el('header');
  header.append(withTip(el('h3', '', 'PEDAL DE EXPRESIÓN'), EXP_NOTE));
  const changed = () => {
    noteEdit();
    updateWriteButton();
  };
  /** @param {ExpKey} k @returns {(v: number) => void} */
  const set = k => v => {
    x[k] = v;
    changed();
  };
  /** @type {[number, string][]} */
  const yesNo = [
    [0, 'No'],
    [1, 'Sí'],
  ];
  const params = expParamsOf(x.MODULE_CTRL);
  if (!params.some(([i]) => i === x.PARA_CTRL))
    params.push([x.PARA_CTRL, EXP_PARAMS[x.PARA_CTRL] ?? `#${x.PARA_CTRL}`]); // parameter of another block
  const choices = el('div', 'choices'),
    faders = el('div', 'faders');
  choices.append(
    choiceControl('FUNCTION', yesNo, x.FUN_SWITCH, set('FUN_SWITCH'), EXP_HELP.FUN_SWITCH),
    choiceControl(
      'BLOQUE',
      MODS.map(([m], i) => /** @type {[number, string]} */ ([i, m])),
      x.MODULE_CTRL,
      v => {
        x.MODULE_CTRL = v;
        if (!expParamsOf(v).some(([i]) => i === x.PARA_CTRL)) x.PARA_CTRL = EXP_BLOCK_START[v]; // first parameter of the block
        card.replaceWith(expCard());
        changed();
      },
      EXP_HELP.MODULE_CTRL,
    ),
    choiceControl('PARÁMETRO', params, x.PARA_CTRL, set('PARA_CTRL'), EXP_HELP.PARA_CTRL),
    choiceControl('EXP VOL', yesNo, x.VOL_SWITCH, set('VOL_SWITCH'), EXP_HELP.VOL_SWITCH),
  );
  faders.append(
    faderControl('Pedal de expresión VOL MIN', 'VOL MIN', 0, 100, x.VOL_MIN, set('VOL_MIN'), EXP_HELP.VOL_MIN),
    faderControl('Pedal de expresión VOL MAX', 'VOL MAX', 0, 100, x.VOL_MAX, set('VOL_MAX'), EXP_HELP.VOL_MAX),
  );
  const row = el('div', 'row');
  row.append(choices, faders);
  card.append(header, el('p', 'model-info', EXP_NOTE), row);
  card.style.setProperty('--n', '4');
  return card;
}

/** @param {EditorLinks} editorLinks */
export function initEditor(editorLinks) {
  links = editorLinks;
  expVisible = load(EXP_KEY, /** @type {number} */ (1)) !== 0;
  const name = $('name');
  name.addEventListener('input', () => {
    state.current.name = name.value;
    noteEdit();
    updateWriteButton();
    const err = name.value && nameError(name.value);
    if (err) notice(err, true);
  });
  $('btn-write').addEventListener('click', writeCurrent);
  $('btn-export').addEventListener('click', () => exportPhb(state.current));
  $('btn-undo').addEventListener('click', undoEdit);
  $('btn-redo').addEventListener('click', redoEdit);
  $('btn-revert').addEventListener('click', revertToSaved);
  document.addEventListener('keydown', ev => {
    // Cmd+Z / Cmd+Shift+Z in «Mandos» (text fields keep their own undo)
    if (ev.key.toLowerCase() !== 'z' || !(ev.metaKey || ev.ctrlKey) || ev.altKey || $('panel-editor').hidden) return;
    if (closest(ev.target, 'input[type=text], input[type=number], input[type=search]')) return;
    ev.preventDefault();
    ev.shiftKey ? redoEdit() : undoEdit();
  });
  document.addEventListener('keydown', ev => {
    // Space in «Mandos» and «Presets»: back to the preset selected before
    if (ev.key !== ' ' || ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey) return;
    if ($('panel-editor').hidden && $('panel-grid').hidden) return;
    if (closest(ev.target, 'input:not([type=range]), select, textarea, [role=menu]')) return; // Space is theirs
    ev.preventDefault(); // on a button too: Space does not press it (Enter does), not even when held
    if (ev.repeat || prevId == null) return;
    selectPreset(prevId);
    $('preset-grid').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  });
  expToggles().forEach(c => {
    c.checked = expVisible;
    c.addEventListener('change', () => setExpVisible(c.checked));
  });
}
