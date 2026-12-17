// Connecting to the pedal and handling all its presets at once: reading them on connect, the last read and the
// factory presets when it is not connected, backup, restore and importing files.
import { state } from './state.js';
import { MODS, SLOTS } from './catalog.js';
import { decodeRecord, recordName, reencodesExactly, makeBackup, parseBackup, changedSlots } from './codec.js';
import { makeFactory } from './analysis.js';
import { open, requestDevice, readRecords, readState, writeRecord, requestRhythm } from './device.js';
import {
  $,
  slotLabel,
  count,
  log,
  notice,
  setStatus,
  download,
  confirmNotice,
  CONFIRM_MS,
  load,
  save,
  must,
  takeFile,
  errorMessage,
  fetchOk,
} from './ui.js';
import { renderEditor, selectFromDevice, reloadCurrent, updateWriteButton, loadPhb } from './editor.js';
import { renderDeviceList, discardPlan } from './presets.js';
import { renderRhythm } from './rhythm.js';

/** @import { ReadPreset, Backup, Phb } from './codec.js' */
/** @import { Factory } from './analysis.js' */
/** @import { HIDDevice } from './state.js' */

/** @param {Uint8Array} raw @returns {ReadPreset} */
const fromRecord = raw => ({ ...decodeRecord(raw), id: raw[0], raw });
/** The records by slot (1–200; slots not read are holes). @param {Uint8Array[]} records */
const fromRecords = records => records.map(raw => raw && fromRecord(raw));

// ---------- Connection ----------
let opening = false; // one connection at a time (the automatic one on load and «Reconectar» could cross)
/** @param {HIDDevice} device */
export async function openDevice(device) {
  if (opening) return;
  opening = true;
  try {
    const info = await open(device);
    setStatus(info ? `Conectada · ${info}` : 'Conectada', 'ok');
    $('btn-connect').textContent = 'Reconectar';
    renderRhythm(); // «Leyendo la batería…» until the pedal reports it
    await readPresets(); // read only: always on connect, and it ends on the pedal's current preset
    await requestRhythm(); // drum machine state (it arrives as a report)
  } finally {
    opening = false;
  }
}

async function connect() {
  if (!('hid' in navigator)) return notice('Este navegador no tiene WebHID: usa Chrome o Edge.', true);
  if (!isSecureContext) return notice('Abre el dashboard desde http://localhost (WebHID exige contexto seguro).', true);
  try {
    const device = await requestDevice();
    if (device) await openDevice(device);
    else
      notice(
        'No se eligió ningún dispositivo. Los navegadores embebidos (Orca, VS Code…) no muestran el selector: usa Chrome o Edge.',
        true,
      );
  } catch (err) {
    setStatus('Error', 'err');
    notice(`No se pudo conectar: ${errorMessage(err)}. ¿Está abierto el editor oficial?`, true);
  }
}

async function readPresets() {
  $('btn-read').disabled = true;
  discardPlan(); // a reorder made on another list (the factory one, say) no longer applies
  state.presets = [];
  state.factoryView = false;
  renderDeviceList(); // the lists say «Leyendo presets…»
  notice('');
  state.presets = fromRecords(await readRecords());
  $('btn-read').disabled = false;
  const read = state.presets.filter(Boolean);
  const mismatches = read.filter(p => !reencodesExactly(p)).map(p => slotLabel(p.id));
  state.formatOk = read.length > 0 && mismatches.length === 0;
  if (!read.length) notice('La pedalera no devolvió presets (revisa el tráfico USB).', true);
  else if (mismatches.length)
    notice(
      `Formato no entendido del todo en ${mismatches.slice(0, 5).join(', ')}` +
        `${mismatches.length > 5 ? '…' : ''}: escritura desactivada. El backup guarda los bytes originales.`,
      true,
    );
  else notice(`${read.length}/200 presets leídos.`, read.length !== SLOTS);
  $('btn-backup').disabled = !read.length;
  renderDeviceList();
  updateWriteButton();
  saveLastRead();
  if (state.device && read.length) await syncCurrent();
}

// The desk takes the pedal's current preset as it sounds now, with the changes made on it even if not saved
async function syncCurrent() {
  const p = await readState(); // [active preset][menu page][9 blocks][expression pedal]
  const blocks = MODS.reduce((sum, [, n]) => sum + 4 + 2 * n, 0);
  if (!p || p.length < 2 + blocks) return log('!', 'la pedalera no devolvió su estado actual');
  if (!selectFromDevice(p)) return;
  log('i', `pedalera en ${slotLabel(p[0])}`);
}

// ---------- Without the pedal ----------
// The last read of the pedal, kept in this browser (backup format, without the .phb): without the pedal the lists
// show it, with your favourites. Updated on every read and after every confirmed write.
const LAST_KEY = 'dnafx-ultima-lectura';
function saveLastRead() {
  if (!state.device || state.presets.filter(Boolean).length !== SLOTS) return;
  save(LAST_KEY, makeBackup(state.presets, { compact: true }));
}

// A preset written to the device and confirmed by it: the lists show it and the last read keeps it
/** @param {number} id @param {ReadPreset} preset */
export function storeWritten(id, preset) {
  state.presets[id] = preset;
  saveLastRead();
}

export function loadLastRead() {
  const j = load(LAST_KEY, /** @type {Backup | null} */ (null));
  if (!j || state.device || state.presets.length) return;
  try {
    state.presets = fromRecords(parseBackup(j));
    const when = new Date(/** @type {string} */ (j.date)).toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    setStatus(`Desconectada · última lectura ${when}`);
    notice(`Sin pedalera: ves tu última lectura (${when}), solo para consultar. Al conectarla se vuelve a leer.`);
    renderDeviceList();
  } catch (err) {
    lastReadDamaged = true; // the factory presets will show (loadFactory), saying why
    log('!', `última lectura guardada dañada: ${errorMessage(err)}`);
    notice('No se pudo usar tu última lectura guardada en este navegador (está dañada).', true);
  }
}
let lastReadDamaged = false;

// The factory copy in src/factory/ (makeFactory), for the «Origen» colours; null = it could not be loaded
/** @type {Factory | null} */
export let factory = null;
export async function loadFactory() {
  let records;
  try {
    records = parseBackup(await (await fetchOk('factory/dnafx-backup-de-fabrica.json')).json());
  } catch (err) {
    // no server, no copy or a damaged one: the «Origen» legend says so, and the cause goes to the console
    console.error('Could not load the factory copy:', err);
    return;
  }
  factory = makeFactory(records.filter(Boolean));
  // without the pedal and nothing read, the lists show the factory presets; on connect, readPresets shows yours
  if (!state.device && !state.presets.length) {
    state.presets = fromRecords(records);
    state.factoryView = true; // no favourites: they belong to your pedal, not to this list
    setStatus('Desconectada · viendo los de fábrica');
    const seen = 'se ven los 200 presets de fábrica, solo para consultar. Al conectarla se cargan los tuyos.';
    if (lastReadDamaged)
      notice(`No se pudo usar tu última lectura guardada en este navegador (está dañada): ${seen}`, true);
    else notice(`Sin pedalera: ${seen}`);
  }
  renderDeviceList();
}

// ---------- Backup and restore ----------
function downloadBackup() {
  const read = state.presets.filter(Boolean);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  download(`dnafx-backup-${stamp}.json`, JSON.stringify(makeBackup(read), null, 1));
  if (read.length !== SLOTS) notice(`Backup parcial: solo ${read.length} de 200 presets.`, true);
}

// Restore: the first click picks the file, the second one confirms; only the slots that differ are written
/** @type {{ name: string, records: Uint8Array[], todo: number[] } | null} */
let restore = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let restoreTimer;
async function onRestoreFile() {
  const f = takeFile($('restore-file'));
  if (!f) return;
  try {
    const records = parseBackup(JSON.parse(await f.text()));
    const todo = changedSlots(records, state.presets);
    if (!todo.length) return notice(`La pedalera ya coincide con ${f.name}: no hay nada que restaurar.`);
    restore = { name: f.name, records, todo };
    const btn = $('btn-restore');
    btn.textContent = `Confirmar: grabar ${count(todo.length, 'preset')}`;
    btn.classList.add('danger');
    restoreTimer = setTimeout(() => {
      resetRestoreButton();
      notice('');
    }, CONFIRM_MS);
    confirmNotice(
      `Restaurar ${f.name}: grabar ${count(todo.length, 'preset')}.`,
      todo.map(id => [id, state.presets[id]?.name, recordName(records[id]), '']),
    );
  } catch (err) {
    notice(`${f.name} no es un backup válido: ${errorMessage(err)}.`, true);
  }
}

async function runRestore() {
  clearTimeout(restoreTimer);
  const { name, records, todo } = must(restore); // the button runs it only with a restore waiting
  resetRestoreButton();
  await writeAndVerify(
    todo.map(id => [id, records[id]]),
    `Restaurar ${name}`,
  );
}

function resetRestoreButton() {
  restore = null;
  const btn = $('btn-restore');
  btn.textContent = 'Restaurar backup…';
  btn.classList.remove('danger');
  btn.disabled = !(state.device && state.formatOk);
}

// With every refresh of the buttons; a restore waiting for its confirmation is left alone
export function updateRestoreButton() {
  if (!restore) resetRestoreButton();
}

// Writes the records one by one and takes each one as good with the pedal's confirmation (reliable in every test,
// including a reorder of 100 checked by reading back); the lists are updated without reading the 200 again.
/** @param {[id: number, record: Uint8Array][]} targets @param {string} what */
export async function writeAndVerify(targets, what) {
  $('btn-restore').disabled = $('btn-write').disabled = true;
  /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('.plan-apply')).forEach(b => {
    b.disabled = true;
  });
  for (const [i, [id, record]] of targets.entries()) {
    notice(`${what}: grabando ${i + 1}/${targets.length} (${slotLabel(id)})…`);
    if (!(await writeRecord(id, record))) {
      updateWriteButton();
      notice(
        `${what}: la pedalera no confirmó ${slotLabel(id)} y se paró en ${i}/${targets.length}. Vuelve a lanzarlo.`,
        true,
      );
      return false;
    }
  }
  for (const [id, record] of targets) state.presets[id] = fromRecord(record);
  saveLastRead();
  if (targets.some(([id]) => id === state.current.id)) reloadCurrent();
  renderEditor();
  notice(`${what}: grabado y confirmado por la pedalera (${count(targets.length, 'preset')}).`);
  return true;
}

// «Importar»: a .phb goes to the desk; a backup only to the lists, to look at it (restoring is «Restaurar backup…»)
async function onImportFile() {
  const f = takeFile($('file'));
  if (!f) return;
  /** @type {Backup & Phb} a backup (with presets) or a .phb; parseBackup or phbToPreset check it */
  let j;
  try {
    j = JSON.parse(await f.text());
  } catch (err) {
    return notice(`${f.name} no es un .phb ni un backup válido: ${errorMessage(err)}.`, true);
  }
  if (Array.isArray(j.presets)) {
    try {
      state.presets = fromRecords(parseBackup(j));
      state.factoryView = false;
      if (!state.device) setStatus(`Desconectada · viendo ${f.name}`);
      renderDeviceList();
      notice(`Backup ${f.name} cargado en la lista (no se ha escrito nada en la pedalera).`);
    } catch (err) {
      notice(`${f.name} no es un backup válido: ${errorMessage(err)}.`, true);
    }
  } else loadPhb(j, f.name);
}

export function initSession() {
  $('btn-connect').addEventListener('click', connect);
  $('btn-read').addEventListener('click', readPresets);
  $('btn-backup').addEventListener('click', downloadBackup);
  $('btn-restore').addEventListener('click', () => (restore ? runRestore() : $('restore-file').click()));
  $('restore-file').addEventListener('change', onRestoreFile);
  $('btn-import').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', onImportFile);
}
