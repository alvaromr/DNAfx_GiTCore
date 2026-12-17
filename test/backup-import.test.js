// Importing a .phb or a backup with the pedal connected, to look at it: nothing is written to the pedal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIXTURES } from './page.js';
import { decodeRecord, encodeRecord } from '../src/js/codec.js';
import { records, openConnected, backupOf, choose, changeOnPedal, changed } from './backup-page.js';

test('Importar… opens the file picker', async () => {
  const page = await openConnected();
  let opened = false;
  page.$('file').addEventListener(
    'click',
    () => {
      opened = true;
    },
    { once: true },
  );
  await page.click(page.$('btn-import'));
  assert.equal(opened, true);
});

test('importing a .phb loads it on the desk over the selected slot, without writing it', async () => {
  const page = await openConnected();
  await changeOnPedal(page, 7);
  await choose(page, 'file', 'PITCH.phb', readFileSync(new URL('presets/PITCH.phb', FIXTURES), 'utf8'));
  assert.equal(page.$('name').value, 'PITCH');
  assert.equal(page.$('display').textContent, 'P007');
  assert.equal(page.notice(), 'PITCH.phb cargado. Para que quede en la pedalera, pulsa «Guardar en P007».');
  assert.equal(page.pedal.sent(0xc3).length, 0);
});

test('importing a .phb of another device warns about what does not fit', async () => {
  const page = await openConnected();
  await changeOnPedal(page, 7);
  const phb = { fileInfo: { device: 'HB100', preset_name: 'Big' }, effectModule: {}, Exp: {} };
  await choose(page, 'file', 'big.phb', JSON.stringify(phb));
  assert.match(
    page.notice(),
    /^big\.phb cargado — preset de HB100; FX\/COMP ausente; .*REVERB ausente\. Para que quede en la pedalera, pulsa «Guardar en P007»\.$/,
  );
  assert.equal(page.isWarn(), true);
});

test('importing a backup shows it in the lists only', async () => {
  const page = await openConnected();
  const shown = changed.map(r => r && Uint8Array.from(r));
  shown[1] = encodeRecord({ ...decodeRecord(records[1]), name: 'Importado' }, 1);
  await choose(page, 'file', 'otro.json', backupOf(shown));
  assert.equal(page.notice(), 'Backup otro.json cargado en la lista (no se ha escrito nada en la pedalera).');
  assert.equal(page.item('device-list', 1).textContent.replace(/\s+/g, ' ').trim(), 'P001Importado');
  assert.equal(page.$('status').textContent, 'Conectada · HB80 V1.0.0');
});

test('importing an invalid backup says why', async () => {
  const page = await openConnected();
  await choose(page, 'file', 'mal.json', '{"presets": [{"id": 1, "record": "00"}]}');
  assert.equal(page.notice(), 'mal.json no es un backup válido: registro 1 no válido.');
});

test('importing a file that is not JSON says so', async () => {
  const page = await openConnected();
  await choose(page, 'file', 'notas.txt', 'hola');
  assert.match(page.notice(), /^notas\.txt no es un \.phb ni un backup válido: Unexpected token .*\.$/);
  assert.equal(page.isWarn(), true);
});

test('importing with no file chosen does nothing', async () => {
  const page = await openConnected();
  const before = page.notice();
  await choose(page, 'file', '', null);
  assert.equal(page.notice(), before);
});

test('without the pedal, an imported backup is named in the status', async () => {
  const page = await openConnected();
  page.hid.unplug();
  await page.flush();
  await choose(page, 'file', 'otro.json', backupOf(records));
  assert.equal(page.$('status').textContent, 'Desconectada · viendo otro.json');
});
