// «Sistema de la pedalera» tab: global settings of the pedal, the same as its SYSTEM menu. They apply at once and
// are not stored in the presets. RESET is deliberately not offered.
import { state } from './state.js';
import { sendSystem } from './device.js';
import { $, el, log, setTip, load, save, must } from './ui.js';

// INPUT LEVEL and OTG: 0 = silence, then 0.5 dB steps with 9 = 0 dB
/** @param {number} s */
const dbLabel = s =>
  s === 0 ? '−∞ dB' : `${s > 9 ? '+' : ''}${((s - 9) / 2).toFixed(1).replace('.', ',').replace('-', '−')} dB`;
/**
 * A setting is a slider (one value from min to max, shown with fmt) or two switches, L and R (0 or 1 each).
 * @typedef {{ name: string, tip: string, min: number, max: number, fmt: (v: number) => string, switches?: undefined }
 *   | { name: string, tip: string, switches: 2 }} Setting
 */
/** @type {Setting[]} */
export const SYSTEM = [
  {
    name: 'INPUT LEVEL',
    min: 0,
    max: 21,
    fmt: dbLabel,
    tip: 'Ganancia de la entrada de guitarra, en pasos de 0,5 dB de −4 a +6 dB (0 = silencio). Súbela si tu guitarra tiene poca salida; bájala si todo satura de más.',
  },
  { name: 'SCREEN', min: 1, max: 20, fmt: String, tip: 'Brillo de la pantalla (1–20).' },
  {
    name: 'CAB SIM',
    switches: 2,
    tip: 'Simulación de pantalla en las salidas: ON la aplica (auriculares, equipo de sonido, grabar); THRU la salta (cuando conectas la pedalera a un ampli de guitarra de verdad). Se ajusta por separado para el canal izquierdo (L) y el derecho (R) de la salida estéreo; por ejemplo, L con simulación a auriculares o equipo y R en THRU hacia un ampli.',
  },
  {
    name: 'OTG',
    min: 0,
    max: 21,
    fmt: dbLabel,
    tip: 'Nivel del audio que sale por el puerto OTG (USB-C) hacia el móvil, la tablet o el Mac, en pasos de 0,5 dB.',
  },
];
// Last known value of each setting, in this browser; to start with, the ones seen on 30-09-2026
const SYSTEM_KEY = 'dnafx-system';
/** @type {number[][]} */
let known = []; // read by initSystem
/** @type {ReturnType<typeof setTimeout>[]} */
const sendTimers = [];

export function initSystem() {
  known = load(SYSTEM_KEY, [[9], [19], [1, 1], [9]]);
  $('system').replaceChildren(
    ...SYSTEM.map((s, i) => {
      const row = el('div', 'sys');
      row.dataset.i = String(i);
      const label = Object.assign(el('label', '', s.name), { htmlFor: `sys${i}` });
      setTip(row, s.tip, label);
      if (s.switches) {
        const select = Object.assign(el('select'), { id: `sys${i}` });
        select.add(new Option('— sin leer —', ''));
        for (const [l, r] of [
          [1, 1],
          [0, 1],
          [1, 0],
          [0, 0],
        ]) {
          select.add(new Option(`L ${l ? 'ON' : 'THRU'} · R ${r ? 'ON' : 'THRU'}`, `${l},${r}`));
        }
        select.addEventListener(
          'change',
          () => select.value && setSystem(i, select.value.split(',').map(Number), true),
        );
        row.append(label, select);
      } else {
        const range = Object.assign(el('input'), {
          type: 'range',
          id: `sys${i}`,
          min: s.min,
          max: s.max,
          step: 1,
          value: s.min,
        });
        range.addEventListener('input', () => setSystem(i, [+range.value], true));
        row.append(label, range, el('output', '', 'sin leer'));
      }
      return row;
    }),
  );
  SYSTEM.forEach((_, i) => {
    if (known[i]) setSystem(i, known[i], false, true);
  });
}

// Shows the value and, if it comes from the user, sends it (grouped, so that moving a slider does not flood the
// device). stale = last known value, not confirmed in this connection (shown in italics).
/** @param {number} i @param {number[]} values @param {boolean} fromUser */
function setSystem(i, values, fromUser, stale = false) {
  const row = must($('system').querySelector(`[data-i="${i}"]`));
  const s = SYSTEM[i];
  row.classList.toggle('stale', stale);
  if (!stale) {
    known[i] = values;
    save(SYSTEM_KEY, known);
  }
  if (s.switches) must(row.querySelector('select')).value = values.join(',');
  else {
    must(row.querySelector('input')).value = String(values[0]);
    must(row.querySelector('output')).textContent = s.fmt(values[0]);
  }
  if (!fromUser || !state.device) return;
  clearTimeout(sendTimers[i]);
  sendTimers[i] = setTimeout(() => sendSystem(i, values).catch(err => log('!', err.message)), 60);
}

/** Setting i changed on the device (u16 LE values). @param {number} i @param {Uint8Array} payload */
export function onSystemReport(i, payload) {
  const values = [];
  for (let k = 0; k + 1 < payload.length; k += 2) values.push(payload[k] | (payload[k + 1] << 8));
  setSystem(i, values, false);
  log('i', `pedalera: ${SYSTEM[i].name} = ${values.join('-')}`);
}
