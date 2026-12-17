// Connecting when something goes wrong: no secure context, no device chosen, the browser refuses, or the pedal
// answers less than expected.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, factoryRecords, one } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';

const records = factoryRecords();
/** The page with the pedal plugged in, not connected yet. @param {import('./fake-pedal.js').PedalOptions} [pedalOptions] */
const open = async (pedalOptions = { records }, { secure = true } = {}) => {
  const pedal = new FakePedal(pedalOptions);
  const hid = new FakeHid({ pedal });
  return { ...(await openPage({ hid, secure })), pedal, hid };
};
/** The factory records, with a NUL inside the name of these slots: decoded, the name is shorter. @param {number[]} ids */
const withNulInName = ids => records.map((r, id) => (r && ids.includes(id) ? Uint8Array.from(r).fill(0, 2, 3) : r));

test('outside a secure context it says to open the dashboard from localhost', async () => {
  const page = await open({ records }, { secure: false });
  await page.click(page.$('btn-connect'));
  assert.equal(page.notice(), 'Abre el dashboard desde http://localhost (WebHID exige contexto seguro).');
  assert.equal(page.isWarn(), true);
  assert.equal(page.hid.requests.length, 0);
});

test('with no device chosen it explains that embedded browsers show no picker', async () => {
  const page = await open();
  page.hid.pick = false;
  await page.click(page.$('btn-connect'));
  assert.equal(
    page.notice(),
    'No se eligió ningún dispositivo. Los navegadores embebidos (Orca, VS Code…) no muestran el selector: usa Chrome o Edge.',
  );
});

test('when the browser cannot open it, it asks whether the official editor is open', async () => {
  const page = await open();
  const { $ } = page;
  page.hid.failRequest = new Error('Failed to open the device');
  await page.click($('btn-connect'));
  assert.equal($('status').textContent, 'Error');
  assert.equal($('status').className, 'pill err');
  assert.equal(page.notice(), 'No se pudo conectar: Failed to open the device. ¿Está abierto el editor oficial?');
});

test('a pedal that sends no preset: nothing to back up and writing stays off', async () => {
  const page = await open({ records, readAll: false });
  const { $ } = page;
  $('btn-connect').click();
  await page.advance(5000);
  assert.equal(page.notice(), 'La pedalera no devolvió presets (revisa el tráfico USB).');
  assert.equal(page.isWarn(), true);
  assert.equal($('btn-backup').disabled, true);
  assert.equal($('btn-restore').disabled, true);
  assert.equal($('device-list').textContent, 'Leyendo presets…');
  assert.equal(page.storage.getItem('dnafx-ultima-lectura'), null);
});

test('a partial read is shown as a warning, and is not kept in this browser', async () => {
  const page = await open({ records: records.map((r, id) => (id <= 150 ? r : undefined)) });
  await page.connect();
  assert.equal(page.notice(), '150/200 presets leídos.');
  assert.equal(page.isWarn(), true);
  assert.equal(page.storage.getItem('dnafx-ultima-lectura'), null);
  assert.equal(page.listSlots('device-list').length, 150);
});

test('Space back to a slot that the last read did not bring shows that slot empty', async () => {
  const page = await open();
  const { $, pedal } = page;
  await page.connect();
  await page.click(one(page.item('device-list', 160), 'button'));
  await page.click(one(page.item('device-list', 5), 'button'));
  pedal.records = records.map((r, id) => (id <= 150 ? r : undefined));
  $('btn-read').click();
  await page.advance(1500);
  page.key(document.body, ' ');
  await page.flush();
  assert.equal($('display').textContent, 'P160');
  assert.equal($('name').value, '');
});

test('records it cannot re-encode byte for byte turn writing off; the backup keeps the original bytes', async () => {
  const page = await open({ records: withNulInName([3, 4, 5, 6, 7, 8]) });
  const { $ } = page;
  await page.connect();
  assert.equal(
    page.notice(),
    'Formato no entendido del todo en P003, P004, P005, P006, P007…: escritura desactivada. El backup guarda los bytes originales.',
  );
  assert.equal(page.isWarn(), true);
  assert.equal($('btn-backup').disabled, false);
  assert.equal($('btn-restore').disabled, true);
  assert.equal($('btn-write').title, 'Formato binario no verificado');
  assert.equal(one(page.item('device-list', 1), 'button', '.trash').disabled, true);
});

test('a single record it cannot re-encode is named without an ellipsis', async () => {
  const page = await open({ records: withNulInName([9]) });
  await page.connect();
  assert.equal(
    page.notice(),
    'Formato no entendido del todo en P009: escritura desactivada. El backup guarda los bytes originales.',
  );
});

test('when the pedal does not tell its current state, the desk stays where it was and the log says so', async () => {
  const page = await open({ records, answersState: false });
  page.$('btn-connect').click();
  await page.advance(1500);
  await page.advance(2000);
  assert.ok(page.logLines().some(l => l.endsWith('! la pedalera no devolvió su estado actual')));
});

test('a state for a slot it did not read leaves the desk without a slot', async () => {
  const page = await open({ records, current: 0, state: records[1].slice(15) });
  await page.connect();
  assert.equal(page.$('display').textContent, 'P---');
});

test('a pedal that does not answer HELLO is connected without model or firmware', async () => {
  const page = await open({ records, answersHello: false });
  page.$('btn-connect').click();
  await page.advance(1500);
  await page.advance(1500);
  assert.equal(page.$('status').textContent, 'Conectada');
});

test('a second «Conectar» while connecting is ignored', async () => {
  const page = await open();
  const { $, pedal } = page;
  $('btn-connect').click();
  await page.flush();
  $('btn-connect').click();
  await page.advance(1500);
  assert.equal(page.hid.requests.length, 2);
  assert.equal(pedal.sent(0x00).length, pedal.sent(0xa0).length); // one greeting per read: the second one did nothing
});
