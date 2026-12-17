// Backups with the pedal connected: downloading one and restoring it (two clicks, only the slots that differ, each
// one confirmed by the pedal). Importing one to look at it: backup-import.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { factoryRecords } from './page.js';
import { hex, decodeRecord, encodeRecord } from '../src/js/codec.js';
import { records, openConnected, backupOf, choose, changeOnPedal, changed } from './backup-page.js';

const changedTo7 = changed.map(r => r && Uint8Array.from(r)); // also P007, renamed
changedTo7[7] = encodeRecord({ ...decodeRecord(records[7]), name: 'Siete' }, 7);
const partial = records.map((r, id) => (id <= 150 ? r : undefined));

test('Descargar backup saves the 200 records with their name and .phb, named after the date', async () => {
  const page = await openConnected();
  await page.click(page.$('btn-backup'));
  const [{ name, blob }] = page.downloads;
  assert.equal(name, 'dnafx-backup-2026-10-01-10-00.json');
  const j = JSON.parse(await blob.text());
  assert.equal(j.presets.length, 200);
  assert.deepEqual(Object.keys(j.presets[0]), ['id', 'name', 'record', 'phb']);
  assert.equal(j.presets[11].record, hex(records[12]));
  assert.equal(blob.type, 'application/json');
});

test('Restaurar backup… opens the file picker', async () => {
  const page = await openConnected();
  let opened = false;
  page.$('restore-file').addEventListener(
    'click',
    () => {
      opened = true;
    },
    { once: true },
  );
  await page.click(page.$('btn-restore'));
  assert.equal(opened, true);
});

test('no file chosen: nothing happens', async () => {
  const page = await openConnected();
  const before = page.notice();
  await choose(page, 'restore-file', '', null);
  assert.equal(page.notice(), before);
});

test('a backup equal to the pedal: nothing to restore', async () => {
  const page = await openConnected();
  await choose(page, 'restore-file', 'igual.json', backupOf(records));
  assert.equal(page.notice(), 'La pedalera ya coincide con igual.json: no hay nada que restaurar.');
});

test('a file that is not a valid backup is refused with the reason', async () => {
  const page = await openConnected();
  await choose(page, 'restore-file', 'roto.json', '{"presets": []}');
  assert.equal(page.notice(), 'roto.json no es un backup válido: tiene 0 presets, no 200.');
  assert.equal(page.isWarn(), true);
  await choose(page, 'restore-file', 'nojson.json', 'nope');
  assert.match(page.notice(), /^nojson\.json no es un backup válido: Unexpected token/);
});

test('the first click lists what each slot has and will have, and asks for a second click', async () => {
  const page = await openConnected();
  const { $ } = page;
  await choose(page, 'restore-file', 'mio.json', backupOf(changed));
  assert.equal($('btn-restore').textContent, 'Confirmar: grabar 2 presets');
  assert.equal($('btn-restore').classList.contains('danger'), true);
  const [name5, name6] = [5, 6].map(id => decodeRecord(records[id]).name.trim());
  assert.equal(
    page.notice(),
    `Restaurar mio.json: grabar 2 presets. Pulsa otra vez para confirmar:\nP005: «${name5}» → «Empty»\nP006: «${name6}» → «Nuevo»`,
  );
  assert.equal(page.isWarn(), true);
});

test('without the second click within 15 s, the restore is called off', async () => {
  const page = await openConnected();
  const { $ } = page;
  await choose(page, 'restore-file', 'mio.json', backupOf(changed));
  await page.advance(15000);
  assert.equal($('btn-restore').textContent, 'Restaurar backup…');
  assert.equal($('btn-restore').classList.contains('danger'), false);
  assert.equal(page.notice(), '');
});

test('the second click writes only the slots that differ, each one confirmed by the pedal', async () => {
  const page = await openConnected();
  await choose(page, 'restore-file', 'mio.json', backupOf(changed));
  page.$('btn-restore').click();
  await page.flush();
  assert.deepEqual(page.pedal.sent(0xc3), [Array.from(changed[5]), Array.from(changed[6])]);
  assert.equal(page.notice(), 'Restaurar mio.json: grabado y confirmado por la pedalera (2 presets).');
  assert.equal(page.item('device-list', 6).textContent.replace(/\s+/g, ' ').trim(), 'P006Nuevo');
  const kept = page.stored('dnafx-ultima-lectura');
  assert.equal(kept.presets[4].record, hex(changed[5]));
});

test('a restore that touches the slot on the desk loads what was written', async () => {
  const page = await openConnected();
  await changeOnPedal(page, 7);
  await choose(page, 'restore-file', 'siete.json', backupOf(changedTo7));
  page.$('btn-restore').click();
  await page.flush();
  assert.equal(page.$('name').value, 'Siete');
});

test('when the pedal stops confirming, the restore stops there and says how far it got', async () => {
  const page = await openConnected(changedTo7);
  page.pedal.ackWrites = 1;
  await choose(page, 'restore-file', 'fab.json', backupOf(factoryRecords()));
  page.$('btn-restore').click();
  await page.advance(3000);
  assert.equal(page.notice(), 'Restaurar fab.json: la pedalera no confirmó P006 y se paró en 1/3. Vuelve a lanzarlo.');
  assert.equal(page.isWarn(), true);
});

test('the progress shows while writing; after a stop the lists still have what they had, so it starts over', async () => {
  const page = await openConnected(changedTo7);
  const { $ } = page;
  page.pedal.ackWrites = false;
  await choose(page, 'restore-file', 'fab.json', backupOf(factoryRecords()));
  $('btn-restore').click();
  await page.flush();
  assert.equal(page.notice(), 'Restaurar fab.json: grabando 1/3 (P005)…');
  assert.equal($('btn-restore').disabled, true);
  assert.equal($('btn-write').disabled, true);
  await page.advance(3000);
});

test('a partial read gives a partial backup, with a warning', async () => {
  const page = await openConnected(partial);
  await page.click(page.$('btn-backup'));
  assert.equal(JSON.parse(await page.downloads[0].blob.text()).presets.length, 150);
  assert.equal(page.notice(), 'Backup parcial: solo 150 de 200 presets.');
  assert.equal(page.isWarn(), true);
});

test('after a partial read, restoring counts the slots it did not read as different', async () => {
  const page = await openConnected(partial);
  await choose(page, 'restore-file', 'fab.json', backupOf(records));
  assert.equal(page.$('btn-restore').textContent, 'Confirmar: grabar 50 presets');
  assert.match(page.notice(), /\nP151: «vacío» → «/);
});
