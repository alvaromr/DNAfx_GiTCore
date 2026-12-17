// Binary formats of the DNAfx GiT Core: USB frames, 159-byte preset records, .phb files and dashboard backups.
// No DOM or browser APIs: the tests import it from Node.
import { CAT, MODS, EXP_KEYS, EXP_PARAMS, RECORD_SIZE, SLOTS, PHB_ALIASES, paramSet } from './catalog.js';
/** @import { Module, Exp, ExpKey } from './catalog.js' */

/**
 * @typedef {object} Preset
 * @property {number | null} id its slot (1–200), or null when it has none
 * @property {string} name up to 14 ASCII characters
 * @property {Module[]} modules the 9 blocks, in MODS order
 * @property {Exp} exp the expression pedal settings
 * @property {Uint8Array} [raw] the record as read from the device, when it was read from it
 */
/** @typedef {Preset & { id: number, raw: Uint8Array }} ReadPreset a preset read from the device, or from a backup */
/**
 * A .phb file of the official editor, as JSON.
 * @typedef {object} Phb
 * @property {{ device?: string, preset_name?: string }} [fileInfo]
 * @property {Record<string, { TYPE: number, SWITCH: number, Data?: Record<string, number> }>} [effectModule]
 * @property {Partial<Exp>} [Exp]
 */
/**
 * A dashboard backup, as JSON (see makeBackup).
 * @typedef {{ device?: string, date?: string, presets?: { id: number, name?: string, record: string, phb?: Phb }[] }} Backup
 */

/** @type {(bytes: ArrayLike<number>) => string} */
export const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(' ');

// ---------- USB frames ----------
// frame = aa 55 | len (u16 LE, counts cmd + data) | cmd | data | CRC-16 (poly 0x1021, init 0, xorout 0xffff,
// big-endian) computed from the len byte onwards
/** @param {Iterable<number>} bytes */
export function crc16(bytes) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc ^ 0xffff;
}

/** @param {number} cmd @param {number[]} [data] */
export function frame(cmd, data = []) {
  const len = data.length + 1;
  const body = [len & 0xff, len >> 8, cmd, ...data];
  const crc = crc16(body);
  return Uint8Array.from([0xaa, 0x55, ...body, crc >> 8, crc & 0xff]);
}

// ---------- Preset records ----------
// record = slot (1 byte) | name (14 ASCII) | 9 blocks | expression pedal (6 x u16 LE)
/** @returns {Preset} */
export function blankPreset() {
  return {
    id: null,
    name: '',
    modules: MODS.map(([, n]) => ({ on: 0, type: 0, v: new Array(n).fill(0) })),
    exp: { MODULE_CTRL: 0, PARA_CTRL: 1, FUN_SWITCH: 0, VOL_SWITCH: 0, VOL_MIN: 0, VOL_MAX: 100 },
  };
}

// Empty preset: the same one the official editor's «Clear preset» leaves (the user's P001 «Empty» matched it byte for
// byte): every block off, neutral values and the name «Empty»
export const EMPTY_PRESET = (() => {
  const p = blankPreset();
  p.name = 'Empty'.padEnd(14);
  const values = [
    [50, 50, 50, 50],
    [50, 50, 50],
    [50, 50, 50, 50, 50, 50],
    [0, 1, 19, 35, 50],
    [20, 20, 20],
    [16, 16, 16, 16, 16, 16, 100, 600, 1250],
    [50, 50, 56, 50, 50, 50, 50],
    [20, 20, 640, 1, 831, 1, 0],
    [80, 25, 40, 40],
  ];
  p.modules.forEach((m, i) => {
    m.v = values[i];
  });
  return p;
})();

// block = on, model and n values, all u16 LE (same layout in the record and in the live-edit frames)
/** Reads block m (n values) at offset o; returns the offset after it. @param {DataView} dv @param {number} o @param {Module} m @param {number} n */
export function decodeModule(dv, o, m, n) {
  m.on = dv.getUint16(o, true);
  m.type = dv.getUint16(o + 2, true);
  for (let k = 0; k < n; k++) m.v[k] = dv.getUint16(o + 4 + 2 * k, true);
  return o + 4 + 2 * n;
}

/** Writes block m (n values) at offset o; returns the offset after it. @param {DataView} dv @param {number} o @param {Module} m @param {number} n */
export function encodeModule(dv, o, m, n) {
  dv.setUint16(o, m.on, true);
  dv.setUint16(o + 2, m.type, true);
  for (let k = 0; k < n; k++) dv.setUint16(o + 4 + 2 * k, m.v[k], true);
  return o + 4 + 2 * n;
}

/** @param {Uint8Array} b @returns {Preset} */
export function decodeRecord(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const p = blankPreset();
  p.id = b[0];
  p.name = String.fromCharCode(...b.slice(1, 15)).replace(/\0.*$/s, '');
  let o = 15;
  MODS.forEach(([, n], i) => {
    o = decodeModule(dv, o, p.modules[i], n);
  });
  EXP_KEYS.forEach((k, i) => {
    p.exp[k] = dv.getUint16(o + 2 * i, true);
  });
  return p;
}

/** @param {Preset} p @param {number} id the slot written in its first byte */
export function encodeRecord(p, id) {
  const b = new Uint8Array(RECORD_SIZE);
  const dv = new DataView(b.buffer);
  b[0] = id;
  for (let i = 0; i < 14 && i < p.name.length; i++) b[1 + i] = p.name.charCodeAt(i);
  let o = 15;
  MODS.forEach(([, n], i) => {
    o = encodeModule(dv, o, p.modules[i], n);
  });
  EXP_KEYS.forEach((k, i) => {
    dv.setUint16(o + 2 * i, p.exp[k], true);
  });
  return b;
}

/** @type {(r: Uint8Array) => string} */
export const recordName = r => String.fromCharCode(...r.slice(1, 15)).replace(/\0.*$/s, '');

/**
 * A preset read from the device (p.raw) that encodes back to the same bytes: its format is fully understood, so
 * writing it cannot change what it does not show.
 * @type {(p: ReadPreset) => boolean}
 */
export const reencodesExactly = p => hex(encodeRecord(p, p.id)) === hex(p.raw);

/** Preset name rules of the device and the official editor: the problem (shown to the user) or null. @param {string} name */
export function nameError(name) {
  if (!name) return 'El preset necesita nombre.';
  if (!/^[\x20-\x7e]{1,14}$/.test(name)) return 'Nombre: máximo 14 caracteres ASCII (sin ñ ni acentos).';
  if (name.includes('_')) return 'Nombre: la app oficial rechaza el guion bajo.';
  return null;
}

// ---------- .phb files (official editor) ----------
// Range of each expression pedal setting: the block (MODS), the parameter (EXP_PARAMS), switches and volumes
/** @type {Record<ExpKey, number>} */
const EXP_MAX = {
  MODULE_CTRL: MODS.length - 1,
  PARA_CTRL: EXP_PARAMS.length - 1,
  FUN_SWITCH: 1,
  VOL_SWITCH: 1,
  VOL_MIN: 100,
  VOL_MAX: 100,
};

/**
 * A .phb as a preset. Every value is kept within what the device accepts (a value out of range is set to the nearest
 * one, with a warning), because the preset may be sent to it at once; a model the HB80 does not have throws.
 * @param {Phb} j @returns {{ preset: Preset, warnings: string[] }}
 */
export function phbToPreset(j) {
  const p = blankPreset();
  /** @type {string[]} */
  const warnings = [];
  /** @type {(label: string, val: unknown, lo: number, hi: number) => number} */
  const fit = (label, val, lo, hi) => {
    const v = Math.min(hi, Math.max(lo, Math.round(Number(val) || 0)));
    if (v !== val) warnings.push(`${label} ${val} fuera de rango: ${v}`);
    return v;
  };
  p.name = j.fileInfo?.preset_name ?? '';
  if (j.fileInfo?.device && j.fileInfo.device !== 'HB80') warnings.push(`preset de ${j.fileInfo.device}`);
  MODS.forEach(([mod], i) => {
    const src = j.effectModule?.[mod];
    if (!src) {
      warnings.push(`${mod} ausente`);
      return;
    }
    const m = p.modules[i];
    m.on = fit(`${mod} SWITCH`, src.SWITCH, 0, 1);
    m.type = src.TYPE;
    if (!(Number.isInteger(m.type) && m.type >= 0 && m.type < CAT[mod].models.length)) {
      throw new Error(`${mod} TYPE ${m.type} no existe en la HB80`);
    }
    if (CAT[mod].models[m.type] === 'EMPTY') warnings.push(`${mod} TYPE ${m.type} es un slot de usuario vacío`);
    const set = paramSet(mod, m.type);
    for (const [key, val] of Object.entries(src.Data ?? {})) {
      const prm = set.find(x => x[0] === (PHB_ALIASES[key] ?? key));
      if (prm) {
        // the range in device units ([lo, hi] is what the screen shows), then in .phb units
        const [name, slot, lo, hi, extra, phbOffset = 0] = prm;
        const [min, max] = Array.isArray(extra) ? [0, extra.length - 1] : [lo - extra, hi - extra];
        m.v[slot] = fit(`${mod} ${name}`, val, min - phbOffset, max - phbOffset) + phbOffset;
      } else if (m.on) warnings.push(`${mod}: ${key} ignorado`);
    }
  });
  for (const k of EXP_KEYS) {
    const v = j.Exp?.[k];
    if (v != null) p.exp[k] = fit(`EXP ${k}`, v, 0, EXP_MAX[k]);
  }
  return { preset: p, warnings };
}

/** @param {Preset} p @returns {string} the .phb text */
export function presetToPhb(p) {
  /** @type {NonNullable<Phb['effectModule']>} */
  const effectModule = {};
  MODS.forEach(([mod], i) => {
    const m = p.modules[i];
    effectModule[mod] = {
      TYPE: m.type,
      SWITCH: m.on,
      Data: Object.fromEntries(paramSet(mod, m.type).map(x => [x[0], m.v[x[1]] - (x[5] ?? 0)])),
    };
  });
  const json = {
    effectModule,
    Exp: { ...p.exp },
    fileInfo: {
      app: 'HB80 Edit',
      app_version: 'V1.0.0',
      device: 'HB80',
      preset_name: p.name.trimEnd(),
      schema: 'HB80 Preset',
      device_version: 'V1.0.0',
    },
  };
  // the official editor escapes slashes ("DS\/OD"); mimicked for compatibility
  return JSON.stringify(json, null, 2).replaceAll('/', '\\/');
}

// ---------- Dashboard backups ----------
// { device, date, presets: [{ id, name, record, phb }] }: the 200 records, each one with its slot in the first byte;
// name and phb are there for people and other tools. compact = only id and record (the copy kept in the browser).
/** @param {(Preset & { id: number })[]} presets @returns {Backup} */
export function makeBackup(presets, { compact = false } = {}) {
  return {
    device: 'HB80',
    date: new Date().toISOString(),
    presets: presets.filter(Boolean).map(p => {
      const record = hex(p.raw ?? encodeRecord(p, p.id));
      return compact ? { id: p.id, record } : { id: p.id, name: p.name, record, phb: JSON.parse(presetToPhb(p)) };
    }),
  };
}

/** The records of a backup by slot; throws if any is not valid or if there are not 200. @param {Backup} j */
export function parseBackup(j) {
  /** @type {Uint8Array[]} */
  const records = [];
  for (const x of j.presets ?? []) {
    const text = String(x.record);
    const raw = Uint8Array.from(text.split(' '), h => parseInt(h, 16));
    // every byte as two hex digits: anything else would be written to the pedal as 0 or cut to 8 bits
    if (
      !/^[0-9a-f]{2}( [0-9a-f]{2})*$/i.test(text) ||
      raw.length !== RECORD_SIZE ||
      raw[0] !== x.id ||
      x.id < 1 ||
      x.id > SLOTS
    )
      throw new Error(`registro ${x.id} no válido`);
    records[x.id] = raw;
  }
  if (records.filter(Boolean).length !== SLOTS)
    throw new Error(`tiene ${records.filter(Boolean).length} presets, no ${SLOTS}`);
  return records;
}

/**
 * Slots whose record in a backup (parseBackup) differs from the one read from the device (p.raw), or was not read.
 * @type {(records: Uint8Array[], presets: ({ raw?: Uint8Array } | undefined)[]) => number[]}
 */
export const changedSlots = (records, presets) =>
  records.flatMap((r, id) => (r && hex(r) !== hex(presets[id]?.raw ?? []) ? [id] : []));
