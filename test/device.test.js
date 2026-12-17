// device.js against the fake pedal: HID reports, frames, waiting for answers, reading and writing records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDom, factoryRecords } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';
import { frame, hex, EMPTY_PRESET, encodeRecord } from '../src/js/codec.js';
/** @import { HIDDevice } from '../src/js/state.js' */

const records = factoryRecords();

/** device.js on a page of its own, with the pedal plugged in and allowed; opened: device.open() has opened it. */
const openDevice = async ({ opened = true } = {}) => {
  const pedal = new FakePedal({ records });
  // its input reports carry data, as WebHID's do: the EventTarget it extends cannot say so to TypeScript
  const hidDevice = /** @type {HIDDevice} */ (/** @type {unknown} */ (pedal));
  const hid = new FakeHid({ pedal, granted: true });
  const page = openDom({ hid });
  const device = await page.module('device.js');
  const { state } = await page.module('state.js');
  if (opened) {
    const info = device.open(hidDevice);
    await page.flush();
    await info;
    pedal.reports = [];
    pedal.frames = [];
  }
  return { page, pedal, hidDevice, hid, device, state };
};
/**
 * The app's frame handler: it takes the frames of cmd 0x16 and records every frame it is given.
 * @param {Awaited<ReturnType<typeof openDevice>>['device']} device
 */
const handle0x16 = device => {
  /** @type {[cmd: number, payload: number[]][]} */
  const frames = [];
  device.setFrameHandler((cmd, payload) => {
    frames.push([cmd, Array.from(payload)]);
    return cmd === 0x16;
  });
  return frames;
};

test('a device without output reports is written with report id 0', async () => {
  const { page, pedal, hidDevice, device } = await openDevice({ opened: false });
  pedal.collections = [{ usagePage: 0xff00, usage: 1 }];
  const info = device.open(hidDevice);
  await page.flush();
  await info;
  assert.deepEqual(
    pedal.reports.map(([id]) => id),
    [0, 0],
  );
});

test('until the app sets its handler, every frame goes to the waiters', async () => {
  const { pedal, device } = await openDevice();
  const wait = device.waitFrame(cmd => cmd === 0x16);
  pedal.report(0x16, [4]);
  assert.deepEqual(await wait, { cmd: 0x16, payload: Uint8Array.from([4]) });
});

test('knownDevice is the pedal the browser already allowed', async () => {
  const { pedal, device } = await openDevice({ opened: false });
  assert.equal(await device.knownDevice(), pedal);
});

test('open() opens the device, takes the report id of its first output report and returns its model', async () => {
  const { page, pedal, hidDevice, device, state } = await openDevice({ opened: false });
  pedal.collections = [
    { usagePage: 0xff00, usage: 1 },
    { usagePage: 0xff00, usage: 2, outputReports: [{ reportId: 3 }] },
  ];
  const info = device.open(hidDevice);
  await page.flush();
  assert.equal(await info, 'HB80 V1.0.0');
  assert.equal(pedal.opened, true);
  assert.equal(state.device, pedal);
  assert.deepEqual(
    pedal.reports.map(([id]) => id),
    [3, 3],
  );
});

test('open() returns an empty model when the pedal does not answer HELLO', async () => {
  const { page, pedal, hidDevice, device } = await openDevice({ opened: false });
  pedal.answersHello = false;
  const info = device.open(hidDevice);
  await page.advance(1500);
  assert.equal(await info, '');
});

test('a frame longer than 63 bytes goes in several HID reports of [length][up to 63 bytes]', async () => {
  const { page, pedal, device } = await openDevice();
  await device.sendRaw(Uint8Array.from({ length: 130 }, (_, i) => i));
  assert.deepEqual(
    pedal.reports.map(([, r]) => r[0]),
    [63, 63, 4],
  );
  assert.deepEqual(
    pedal.reports.map(([, r]) => r.length),
    [64, 64, 64],
  );
  assert.deepEqual(Array.from(pedal.reports[2][1].slice(0, 5)), [4, 126, 127, 128, 129]);
  assert.equal(page.logLines().at(-1), `10:00:00.000 → 04 7e 7f 80 81`);
});

test('a failed send rejects, and the next sends still go out', async () => {
  const { pedal, device } = await openDevice();
  const sendReport = pedal.sendReport;
  pedal.sendReport = async () => {
    throw new Error('USB caído');
  };
  await assert.rejects(device.send(0x8c, []), /USB caído/);
  pedal.sendReport = sendReport;
  await device.send(0x8c, []);
  assert.equal(pedal.reports.length, 1);
});

test('bytes before the aa 55 header are skipped, and a frame split in two reports is put back together', async () => {
  const { pedal, device } = await openDevice();
  const frames = handle0x16(device);
  const f = frame(0x55, [1, 2, 3]);
  pedal.reportBytes(Uint8Array.from([0x00, 0xaa, 0x01, 0xaa, 0xaa, ...f.slice(1, 6)]));
  pedal.reportBytes(f.slice(6));
  assert.deepEqual(frames, [[0x55, [1, 2, 3]]]);
});

test('a frame the app does not handle is logged with its printable text and goes to the waiters', async () => {
  const { page, pedal, device } = await openDevice();
  handle0x16(device);
  const wait = device.waitFrame(cmd => cmd === 0x99);
  pedal.report(0x99, [0x48, 0x42, 0x01]);
  assert.deepEqual(await wait, { cmd: 0x99, payload: Uint8Array.from([0x48, 0x42, 0x01]) });
  assert.equal(page.logLines().at(-1), '10:00:00.000 i trama cmd 0x99 (3 B): HB·');
});

test('a waiter ignores the frames that do not match and takes the first one that does', async () => {
  const { pedal, device } = await openDevice();
  const wait = device.waitFrame(cmd => cmd === 0x77);
  pedal.report(0x98, [1]);
  pedal.report(0x77, [2]);
  pedal.report(0x77, [3]);
  assert.deepEqual(await wait, { cmd: 0x77, payload: Uint8Array.from([2]) });
});

test('a frame the app handles does not reach the waiters', async () => {
  const { page, pedal, device } = await openDevice();
  handle0x16(device);
  const wait = device.waitFrame(cmd => cmd === 0x16, 100);
  pedal.report(0x16, [4]);
  await page.advance(100);
  assert.equal(await wait, null);
});

test('readRecords returns the 200 records by slot', async () => {
  const { page, pedal, device } = await openDevice();
  const read = device.readRecords();
  await page.advance(1500);
  const got = await read;
  assert.equal(got.filter(Boolean).length, 200);
  assert.equal(hex(got[200]), hex(records[200]));
  assert.deepEqual(pedal.sent(0x31).at(-1), [1]);
  assert.deepEqual(pedal.sent(0xa0).at(-1), [1]);
});

test('readRecords gives up 5 s after asking if no record arrives', async () => {
  const { page, pedal, device } = await openDevice();
  pedal.readAll = false;
  const read = device.readRecords();
  await page.advance(4999);
  let done = false;
  read.then(() => {
    done = true;
  });
  await page.flush();
  assert.equal(done, false);
  await page.advance(1);
  assert.deepEqual(await read, []);
});

test('readState returns the STATE_RX payload, or null after 2 s', async () => {
  const { page, pedal, device } = await openDevice();
  const s = device.readState();
  await page.flush();
  assert.deepEqual(Array.from((await s) ?? []), [1, 0, ...records[1].slice(15)]);
  pedal.answersState = false;
  const none = device.readState();
  await page.advance(2000);
  assert.equal(await none, null);
});

test('writeRecord sends the record and is true once the pedal confirms its slot', async () => {
  const { page, pedal, device } = await openDevice();
  const record = encodeRecord(EMPTY_PRESET, 9);
  const ok = device.writeRecord(9, record);
  await page.flush();
  assert.equal(await ok, true);
  assert.deepEqual(pedal.sent(0xc3).at(-1), Array.from(record));
  assert.equal(hex(pedal.records[9] ?? []), hex(record));
});

test('writeRecord is false when the pedal does not confirm within 3 s', async () => {
  const { page, pedal, device } = await openDevice();
  pedal.ackWrites = false;
  const ok = device.writeRecord(9, encodeRecord(EMPTY_PRESET, 9));
  await page.advance(3000);
  assert.equal(await ok, false);
});

test('live and global commands: preset, block, system and drum machine', async () => {
  const { pedal, device } = await openDevice();
  await device.sendPreset(42);
  await device.sendModule(4, { on: 1, type: 2, v: [10, 300, 7] });
  await device.sendSystem(2, [1, 0]);
  await device.sendRhythm({ sw: 1, mode: 0, style: 16, vol: 10, bpm: 300 });
  await device.requestRhythm();
  assert.deepEqual(pedal.sent(0x96).at(-1), [42]);
  assert.deepEqual(pedal.sent(0x86).at(-1), [1, 0, 2, 0, 10, 0, 0x2c, 1, 7, 0]);
  assert.deepEqual(pedal.sent(0xa6).at(-1), [1, 0, 0, 0]);
  assert.deepEqual(pedal.sent(0x8d).at(-1), [1, 0, 16, 10, 0x2c, 1]);
  assert.deepEqual(pedal.sent(0x8c).at(-1), []);
});

test('printable keeps ASCII and turns every run of other bytes into one dot', async () => {
  const { device } = await openDevice({ opened: false });
  assert.equal(device.printable([0x41, 0, 1, 0x42, 0x7f]), 'A·B·');
});

test('requestDevice returns the device chosen in the browser, or undefined', async () => {
  const { pedal, hid, device } = await openDevice({ opened: false });
  assert.equal(await device.requestDevice(), pedal);
  hid.pick = false;
  assert.equal(await device.requestDevice(), undefined);
});
