// USB connection to the pedal (WebHID) and its protocol.
// HID report (64 bytes) = [number of valid bytes][up to 63 bytes of a frame]; the frame format is in codec.js.
// Reverse engineered from lminiero/dnafx-editor, ThijsWithaar/MooerManager and the official editor; every command
// below was checked against the device. Never send 0x8b (factory reset), 0xb7 or 0x200.
import { state } from './state.js';
import { hex, frame, crc16, encodeModule } from './codec.js';
import { MODS, RECORD_SIZE } from './catalog.js';
import { log } from './ui.js';

export const VENDOR_ID = 0x0483,
  PRODUCT_ID = 0x5703;

// host → device (TX) and device → host (RX)
export const CMD = {
  HELLO: 0x00,
  // change preset; the device reports the changes made with its own controls
  PRESET_TX: 0x96,
  PRESET_RX: 0x16,
  // live edit of block i (+ i): on, model and values, as in the record. Only the edit buffer changes; nothing is
  // stored until the preset is written. The device reports the changes made with its controls.
  MODULE_TX: 0x82,
  MODULE_RX: 0x02,
  // global settings (+ i, u16 LE values); the device reports changes made on it. They cannot be read on connect.
  SYSTEM_TX: 0xa4,
  SYSTEM_RX: 0x24,
  // drum machine (official editor's sendRhythm): set with RHYTHM_TX (no reply), ask with RHYTHM_READ; the device
  // answers, and reports every change made on it, with RHYTHM_RX. Data: on, mode, style, volume, BPM u16 LE.
  RHYTHM_TX: 0x8d,
  RHYTHM_READ: 0x8c,
  RHYTHM_RX: 0x0c,
  // current state: [active preset][menu page][9 blocks as they sound now, unsaved changes included][expression pedal]
  STATE_READ: 0xb0,
  STATE_RX: 0x30,
  // store a record in its slot; the device confirms with its slot once stored (~190 ms, its limit)
  WRITE: 0xc3,
  WRITE_ACK: 0x43,
  // read all: the device sends the 200 records, one per frame
  READ_ALL_1: 0x31,
  READ_ALL_2: 0xa0,
  MENU_RX: 0x34, // a menu page was opened on the device: nothing changes in the sound
};

/** @typedef {(cmd: number, payload: Uint8Array) => boolean} FrameHandler true = it took the frame */
/** @import { HID, HIDDevice, Rhythm } from './state.js' */
/** @import { Module } from './catalog.js' */

let reportId = 0;
/** @type {number[]} */
let rx = []; // frame being reassembled from the HID reports
/** @type {FrameHandler[]} */
let waiters = []; // waitFrame() predicates
/** @type {((payload: Uint8Array) => void) | null} */
let collector = null; // readRecords() in progress
/** @type {FrameHandler} */
let frameHandler = () => false; // the app's handler for device reports (see setFrameHandler)
const hid = () => /** @type {Navigator & { hid: HID }} */ (navigator).hid; // only where the browser has WebHID

// Sends are chained so that two frames never interleave; the caller gets the rejection of its own send
let txChain = Promise.resolve();
/** @param {Uint8Array} bytes */
export function sendRaw(bytes) {
  const p = txChain.then(async () => {
    for (let i = 0; i < bytes.length; i += 63) {
      const chunk = bytes.slice(i, i + 63);
      const report = new Uint8Array(64);
      report[0] = chunk.length;
      report.set(chunk, 1);
      log('→', hex(report.slice(0, 1 + chunk.length)));
      // null only when unplugged while sending: the send then rejects with a TypeError, which its caller logs
      await /** @type {HIDDevice} */ (state.device).sendReport(reportId, report);
    }
  });
  txChain = p.catch(() => {});
  return p;
}

/** @param {number} cmd @param {number[]} data */
export const send = (cmd, data) => sendRaw(frame(cmd, data));
/** @param {Uint8Array | number[]} b */
export const printable = b => String.fromCharCode(...b).replace(/[^\x20-\x7e]+/g, '·');

/** @param {Event & { data: DataView }} e */
function onInputReport(e) {
  const d = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength);
  const chunk = d.slice(1, 1 + Math.min(d[0], 63));
  log('←', hex(chunk));
  for (const byte of chunk) {
    if (rx.length === 0 && byte !== 0xaa) continue;
    if (rx.length === 1 && byte !== 0x55) {
      rx = byte === 0xaa ? [0xaa] : [];
      continue;
    }
    rx.push(byte);
    if (rx.length >= 4 && rx.length === 4 + (rx[2] | (rx[3] << 8)) + 2) {
      handleFrame(Uint8Array.from(rx));
      rx = [];
    }
  }
}

/** @param {Uint8Array} f */
function handleFrame(f) {
  const len = f[2] | (f[3] << 8);
  const cmd = f[4];
  const payload = f.slice(5, 4 + len);
  if (crc16(f.slice(2, 4 + len)) !== ((f[4 + len] << 8) | f[5 + len]))
    log('!', `CRC incorrecto en trama cmd ${cmd.toString(16)}`);
  if (collector && payload.length === RECORD_SIZE) return collector(payload);
  if (frameHandler(cmd, payload)) return;
  log('i', `trama cmd 0x${cmd.toString(16)} (${payload.length} B): ${printable(payload)}`);
  waiters = waiters.filter(w => !w(cmd, payload));
}

/** handler(cmd, payload) → true if it handled a report of the device (preset change, block edited on it…) @param {FrameHandler} handler */
export const setFrameHandler = handler => {
  frameHandler = handler;
};

/**
 * First frame not handled elsewhere that matches pred(cmd, payload), or null after ms
 * @param {FrameHandler} pred
 * @returns {Promise<{ cmd: number, payload: Uint8Array } | null>}
 */
export function waitFrame(pred, ms = 1500) {
  return new Promise(resolve => {
    const t = setTimeout(() => {
      waiters = waiters.filter(w => w !== fn);
      resolve(null);
    }, ms);
    /** @type {FrameHandler} */
    const fn = (cmd, payload) => {
      if (!pred(cmd, payload)) return false;
      clearTimeout(t);
      resolve({ cmd, payload });
      return true;
    };
    waiters.push(fn);
  });
}

/** The pedal chosen in the browser's picker, or undefined if none was chosen. @returns {Promise<HIDDevice | undefined>} */
export const requestDevice = async () =>
  (await hid().requestDevice({ filters: [{ vendorId: VENDOR_ID, productId: PRODUCT_ID }] }))[0];
export const knownDevice = async () =>
  (await hid().getDevices()).find(d => d.vendorId === VENDOR_ID && d.productId === PRODUCT_ID);
/** @param {(device: HIDDevice) => void} fn run when a HID device is unplugged */
export const onUnplug = fn => hid().addEventListener('disconnect', e => fn(e.device));

/**
 * Opens the device and greets it like lminiero/dnafx-editor (a report of 8 zeros, then HELLO); returns its answer
 * (model and firmware versions)
 * @param {HIDDevice} device
 */
export async function open(device) {
  if (!device.opened) await device.open();
  state.device = device;
  const outputs = device.collections.flatMap(c => c.outputReports ?? []);
  reportId = outputs[0]?.reportId ?? 0;
  log(
    'i',
    `${device.productName} — colecciones: ${device.collections
      .map(c => `usagePage 0x${c.usagePage.toString(16)} usage 0x${c.usage.toString(16)}`)
      .join(', ')}; reportId ${reportId}`,
  );
  device.addEventListener('inputreport', onInputReport);
  const hello = new Uint8Array(64);
  hello[0] = 8;
  log('→', hex(hello.slice(0, 9)));
  await device.sendReport(reportId, hello);
  await send(CMD.HELLO, [0x00]);
  const info = await waitFrame(() => true);
  return info ? printable(info.payload).replace(/·+/g, ' ').trim() : '';
}

/** The device was unplugged: forgotten if it is the open one; true if it was. @param {HIDDevice} device */
export function forget(device) {
  if (device !== state.device) return false;
  state.device = null;
  return true;
}

// The 200 records by slot. The device sends them one per frame; the read ends 1.5 s after the last one.
export async function readRecords() {
  /** @type {Uint8Array[]} */
  const records = [];
  /** @type {Promise<Uint8Array[]>} */
  const done = new Promise(resolve => {
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    /** @param {number} ms */
    const touch = ms => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        collector = null;
        resolve(records);
      }, ms);
    };
    collector = payload => {
      records[payload[0]] = payload;
      touch(1500);
    };
    touch(5000); // time until the first record
  });
  await send(CMD.READ_ALL_1, [0x01]);
  await send(CMD.READ_ALL_2, [0x01]);
  return done;
}

// Payload of STATE_RX, or null
export async function readState() {
  const reply = waitFrame(cmd => cmd === CMD.STATE_RX, 2000);
  await send(CMD.STATE_READ, [0x01]);
  return (await reply)?.payload ?? null;
}

// Writes a record and waits for the device to confirm it. Checked: writing and reading back gives the same bytes.
// The page change (0xb4) that lminiero/dnafx-editor sent before each preset is not needed and cost ~130 ms each.
/** @param {number} id @param {Uint8Array} record */
export async function writeRecord(id, record) {
  const ack = waitFrame((cmd, payload) => cmd === CMD.WRITE_ACK && payload[0] === id, 3000);
  await sendRaw(frame(CMD.WRITE, Array.from(record)));
  return !!(await ack);
}

/** @param {number} id */
export const sendPreset = id => send(CMD.PRESET_TX, [id]);

/** @param {number} i @param {Module} m */
export function sendModule(i, m) {
  const n = MODS[i][1];
  const bytes = new Uint8Array(4 + 2 * n);
  encodeModule(new DataView(bytes.buffer), 0, m, n);
  return send(CMD.MODULE_TX + i, Array.from(bytes));
}

/** @param {number} i @param {number[]} values */
export const sendSystem = (i, values) =>
  send(
    CMD.SYSTEM_TX + i,
    values.flatMap(v => [v & 0xff, v >> 8]),
  );

/** @param {Rhythm} rhythm */
export const sendRhythm = ({ sw, mode, style, vol, bpm }) =>
  send(CMD.RHYTHM_TX, [sw, mode, style, vol, bpm & 0xff, bpm >> 8]);
export const requestRhythm = () => send(CMD.RHYTHM_READ, []);
