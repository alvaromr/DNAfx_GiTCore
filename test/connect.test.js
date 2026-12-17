// Connecting to the pedal: the greeting, reading the 200 presets, the desk on the pedal's preset as it sounds now,
// the drum machine state, the reports of the pedal's own controls and unplugging it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, factoryRecords, blockOffset, one } from './page.js';
import { $ } from '../src/js/ui.js';
import { FakePedal, FakeHid, VENDOR_ID, PRODUCT_ID } from './fake-pedal.js';
import { hex, frame } from '../src/js/codec.js';

const AMP = 2;
const records = factoryRecords();
const state = records[7].slice(15); // the pedal plays P007 with the AMP GAIN raised on its knob, not saved
state[blockOffset(AMP) + 4] = 99;
/** The page with the pedal plugged in, not connected yet. */
const open = async () => {
  const pedal = new FakePedal({ records, current: 7, state });
  const hid = new FakeHid({ pedal });
  return { ...(await openPage({ hid })), pedal, hid };
};
/** The page connected to the pedal, with the 200 presets read. */
const openConnected = async () => {
  const page = await open();
  await page.connect();
  return page;
};
const ampGain = () => one($('chain').children[AMP], 'input', '.faders input[type=number]').value;

test('Conectar asks the browser for the DNAfx GiT Core only', async () => {
  const page = await open();
  page.$('btn-connect').click();
  await page.advance(1500); // the last record arrives: the read ends 1.5 s later
  assert.deepEqual(page.hid.requests, [{ filters: [{ vendorId: VENDOR_ID, productId: PRODUCT_ID }] }]);
});

test('it greets the pedal with 8 zeros and HELLO, and shows its model and firmware', async () => {
  const { $, pedal } = await openConnected();
  assert.deepEqual(Array.from(pedal.reports[0][1].slice(0, 9)), [8, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(pedal.frames.map(f => [f.cmd, ...f.data]).slice(0, 5), [
    [0x00, 0],
    [0x31, 1],
    [0xa0, 1],
    [0xb0, 1],
    [0x8c],
  ]);
  assert.equal($('status').textContent, 'Conectada · HB80 V1.0.0');
  assert.equal($('status').className, 'pill ok');
  assert.equal($('btn-connect').textContent, 'Reconectar');
});

test('every preset read re-encodes to its bytes: writing is allowed and the read is kept in this browser', async () => {
  const page = await openConnected();
  const { $ } = page;
  assert.equal(page.notice(), '200/200 presets leídos.');
  assert.equal(page.isWarn(), false);
  assert.equal($('btn-read').disabled, false);
  assert.equal($('btn-backup').disabled, false);
  assert.equal($('btn-restore').disabled, false);
  const kept = page.stored('dnafx-ultima-lectura');
  assert.equal(kept.device, 'HB80');
  assert.equal(kept.date, '2026-10-01T10:00:01.500Z');
  assert.equal(kept.presets.length, 200);
  assert.deepEqual(kept.presets[6], { id: 7, record: hex(records[7]) });
});

test("the desk takes the pedal's current preset as it sounds now, with the unsaved change", async () => {
  const page = await openConnected();
  const { $ } = page;
  assert.equal($('display').textContent, 'P007');
  assert.equal(one(page.item('device-list', 7), 'button').getAttribute('aria-current'), 'true');
  assert.equal(ampGain(), '99');
  assert.equal($('btn-write').textContent, 'Guardar en P007');
  assert.equal($('btn-write').disabled, false); // it differs from what is stored in P007
  assert.equal($('btn-undo').disabled, true); // what the pedal plays is where the history starts
  assert.ok(page.logLines().some(l => l.endsWith('i pedalera en P007')));
});

test('after the read it asks for the drum machine state and shows it', async () => {
  const { $, pedal } = await openConnected();
  assert.deepEqual(pedal.sent(0x8c), [[]]);
  assert.equal($('rh-now').textContent, '■ PUNK · 120 BPM');
});

test('the USB log keeps its last 399 lines, each one with its time', async () => {
  const page = await openConnected();
  const lines = page.logLines();
  assert.equal(lines.length, 399);
  assert.equal(lines.at(-1), `10:00:01.500 ← ${hex(frame(0x0c, page.pedal.rhythm))}`);
});

test('a preset chosen on the pedal (its VALUE knob) moves the desk and the list there', async () => {
  const page = await openConnected();
  const { $, pedal } = page;
  pedal.report(0x16, [12]);
  await page.flush();
  assert.equal($('display').textContent, 'P012');
  assert.equal($('name').value.trim(), 'Clean Pass');
  assert.ok(page.logLines().some(l => l.endsWith('i pedalera: cambio a P012')));
  assert.equal(pedal.sent(0x96).length, 0); // the pedal is not told what it just did
});

test('a block changed on the pedal is shown on the desk and can be undone', async () => {
  const page = await openConnected();
  const amp = Array.from(records[7].slice(15 + blockOffset(AMP), 15 + blockOffset(AMP + 1)));
  amp[4] = 33; // GAIN
  page.pedal.report(0x02 + AMP, amp);
  await page.flush();
  assert.equal(ampGain(), '33');
  assert.ok(page.logLines().at(-1)?.endsWith('i pedalera: AMP cambiado'));
  await page.advance(400);
  assert.equal(page.$('btn-undo').disabled, false);
});

test('a block report with the wrong length is not applied and is logged as an unknown frame', async () => {
  const page = await openConnected();
  page.pedal.report(0x02 + AMP, [1, 0]);
  await page.flush();
  assert.equal(ampGain(), '99');
  assert.ok(page.logLines().at(-1)?.endsWith('i trama cmd 0x4 (2 B): ·'));
});

test('a menu page opened on the pedal changes nothing and is not logged as unknown', async () => {
  const page = await openConnected();
  page.pedal.report(0x34, [4, 0]);
  await page.flush();
  assert.equal(page.logLines().at(-1), '10:00:01.500 ← aa 55 03 00 34 04 00 c4 8c'); // only the report received
});

test('a frame with a wrong CRC is logged, and still handled', async () => {
  const page = await openConnected();
  const f = frame(0x16, [5]);
  f[f.length - 1] ^= 0xff;
  page.pedal.reportBytes(f);
  await page.flush();
  assert.ok(page.logLines().some(l => l.endsWith('! CRC incorrecto en trama cmd 16')));
  assert.equal(page.$('display').textContent, 'P005');
});

test('Releer presets reads the 200 again', async () => {
  const page = await openConnected();
  const { $, pedal } = page;
  const reads = pedal.sent(0xa0).length;
  $('btn-read').click();
  await page.flush();
  assert.equal($('btn-read').disabled, true);
  assert.equal($('device-list').textContent, 'Leyendo presets…');
  await page.advance(1500);
  assert.equal(pedal.sent(0xa0).length, reads + 1);
  assert.equal($('btn-read').disabled, false);
});

test('unplugging the pedal disables the actions that need it', async () => {
  const page = await openConnected();
  const { $ } = page;
  page.hid.unplug();
  await page.flush();
  assert.equal($('status').textContent, 'Desconectada');
  assert.equal($('status').className, 'pill err');
  assert.equal($('btn-read').disabled, true);
  assert.equal($('btn-write').disabled, true);
  assert.equal(one(page.item('device-list', 1), 'button').draggable, false);
  assert.equal($('rh-notice').textContent, 'Conecta la pedalera para usar la batería.');
});

test('the disconnection of another HID device is ignored', async () => {
  const page = await openConnected();
  const { $ } = page;
  $('status').textContent = 'x';
  page.hid.dispatchEvent(Object.assign(new Event('disconnect'), { device: {} }));
  await page.flush();
  assert.equal($('status').textContent, 'x');
});
