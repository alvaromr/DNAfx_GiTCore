// A fake DNAfx GiT Core for the tests: an in-memory HIDDevice that speaks the protocol of device.js (frames split in
// 64-byte HID reports) and answers like the real pedal. It never touches a real USB device.
import { frame } from '../src/js/codec.js';
/** @import { HIDDevice } from '../src/js/state.js' */

export const VENDOR_ID = 0x0483;
export const PRODUCT_ID = 0x5703;

/**
 * records: the 200 records by slot (a missing one, as after a partial read, is not sent). current: the active slot. state: the 9 blocks and the expression pedal as they
 * sound now (STATE_RX after the active slot and the menu page); by default, those of the active record.
 * ackWrites: false = the pedal never confirms a write; a number = it confirms only that many.
 * @typedef {object} PedalOptions
 * @property {(Uint8Array | number[] | undefined)[]} records
 * @property {number} [current]
 * @property {Uint8Array | number[] | null} [state]
 * @property {number[]} [rhythm]
 * @property {string} [info]
 * @property {boolean} [answersHello]
 * @property {boolean} [answersState]
 * @property {boolean} [readAll]
 * @property {boolean | number} [ackWrites]
 */

export class FakePedal extends EventTarget {
  vendorId = VENDOR_ID;
  productId = PRODUCT_ID;
  productName = 'DNAfx GiT Core';
  opened = false;
  /** @type {HIDDevice['collections']} */
  collections = [{ usagePage: 0xff00, usage: 0x01, outputReports: [{ reportId: 0 }] }];
  /** @type {[reportId: number, bytes: Uint8Array][]} */
  reports = []; // every HID report received
  /** @type {{ cmd: number, data: number[] }[]} */
  frames = []; // every frame received
  /** @type {number[]} */
  rx = [];

  /** @param {PedalOptions} options */
  constructor({
    records,
    current = 1,
    state = null,
    rhythm = [0, 0, 16, 10, 120, 0],
    info = 'HB80\0V1.0.0',
    answersHello = true,
    answersState = true,
    readAll = true,
    ackWrites = true,
  }) {
    super();
    /** @type {(Uint8Array | undefined)[]} */
    this.records = records.map(r => r && Uint8Array.from(r));
    this.current = current;
    this.state = state;
    this.rhythm = rhythm;
    this.info = info;
    this.answersHello = answersHello;
    this.answersState = answersState;
    this.readAll = readAll;
    this.ackWrites = ackWrites;
  }

  async open() {
    this.opened = true;
  }

  /** @param {number} reportId @param {Uint8Array} report */
  async sendReport(reportId, report) {
    this.reports.push([reportId, Uint8Array.from(report)]);
    for (const byte of report.slice(1, 1 + report[0])) {
      this.rx.push(byte);
      const rx = this.rx;
      if (rx[0] !== 0xaa || (rx.length > 1 && rx[1] !== 0x55)) {
        this.rx = [];
        continue;
      } // the greeting of 8 zeros
      if (rx.length >= 4 && rx.length === 4 + (rx[2] | (rx[3] << 8)) + 2) {
        this.rx = [];
        const f = { cmd: rx[4], data: rx.slice(5, rx.length - 2) };
        this.frames.push(f);
        setImmediate(() => this.onFrame(f)); // like the pedal, it answers once the host has finished sending
      }
    }
  }

  /** @param {{ cmd: number, data: number[] }} f */
  onFrame({ cmd, data }) {
    if (cmd === 0x00 && this.answersHello)
      this.report(
        0x00,
        [...this.info].map(c => c.charCodeAt(0)),
      );
    else if (cmd === 0xa0 && this.readAll) for (const r of this.records) r && this.report(0x20, r);
    else if (cmd === 0xb0 && this.answersState) this.report(0x30, this.stateBytes());
    else if (cmd === 0x8c) this.report(0x0c, this.rhythm);
    else if (cmd === 0x96) this.current = data[0];
    else if (cmd === 0xc3) this.onWrite(data);
  }

  /** @param {number[]} record */
  onWrite(record) {
    if (this.ackWrites === false || this.ackWrites === 0) return;
    if (typeof this.ackWrites === 'number') this.ackWrites--;
    this.records[record[0]] = Uint8Array.from(record);
    this.report(0x43, [record[0]]);
  }

  stateBytes() {
    const record = this.records[this.current];
    if (!this.state && !record) throw new Error(`the fake pedal has no record in its current slot, ${this.current}`);
    return [this.current, 0, ...(this.state ?? record?.slice(15) ?? [])];
  }

  /** Sends a frame to the host, split in HID reports of up to 63 bytes, like the pedal. @param {number} cmd @param {ArrayLike<number>} payload */
  report(cmd, payload) {
    this.reportBytes(frame(cmd, Array.from(payload)));
  }

  /** @param {Uint8Array} bytes */
  reportBytes(bytes) {
    for (let i = 0; i < bytes.length; i += 63) {
      const chunk = bytes.slice(i, i + 63);
      const data = new Uint8Array(64);
      data[0] = chunk.length;
      data.set(chunk, 1);
      this.dispatchEvent(Object.assign(new Event('inputreport'), { data: new DataView(data.buffer) }));
    }
  }

  /** Frames received with a command, as arrays of bytes. @param {number} cmd */
  sent(cmd) {
    return this.frames.filter(f => f.cmd === cmd).map(f => Array.from(f.data));
  }
}

/** navigator.hid with the pedal plugged in (or none): chosen in the browser's picker and remembered after that. */
export class FakeHid extends EventTarget {
  /**
   * pedal: the one plugged in, or null. granted: the browser already allowed it. pick: the user chooses it in the
   * picker. failRequest: the error the picker throws, or null.
   * @param {{ pedal?: FakePedal | null, granted?: boolean, pick?: boolean, failRequest?: Error | null }} [options]
   */
  constructor({ pedal = null, granted = false, pick = true, failRequest = null } = {}) {
    super();
    this.pedal = pedal;
    this.granted = granted;
    this.pick = pick;
    this.failRequest = failRequest;
    /** @type {unknown[]} */
    this.requests = [];
  }

  /** @param {unknown} options */
  async requestDevice(options) {
    this.requests.push(options);
    if (this.failRequest) throw this.failRequest;
    if (!this.pick || !this.pedal) return [];
    this.granted = true;
    return [this.pedal];
  }

  async getDevices() {
    return this.granted && this.pedal ? [this.pedal] : [];
  }

  unplug() {
    const pedal = this.pedal;
    this.dispatchEvent(Object.assign(new Event('disconnect'), { device: pedal }));
  }
}
