// «Mandos» with the pedal connected: undo and redo, restoring what is saved, writing to the slot (two clicks),
// export and the keyboard shortcuts. Choosing and editing presets: editor.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { one } from './page.js';
import { decodeRecord, encodeRecord, hex, phbToPreset } from '../src/js/codec.js';
import { $ } from '../src/js/ui.js';
import { records, openConnected, select, openOn12, gain, moveGain, lastSent } from './editor-page.js';

test('each pause in the editing is one undo step; redo goes forward again', async () => {
  const page = await openOn12();
  await moveGain(page, 13);
  assert.equal($('btn-undo').disabled, false);
  await moveGain(page, 20);
  assert.equal(gain(), '20');
  $('btn-undo').click();
  assert.equal(gain(), '13');
  assert.equal($('btn-redo').disabled, false);
  $('btn-redo').click();
  assert.equal(gain(), '20');
  assert.equal($('btn-redo').disabled, true);
  await page.advance(40);
  assert.equal(lastSent(page, 0x84)[4], 20); // undo and redo sound live too
});

test('undo with nothing to undo, or redo with nothing to redo, changes nothing', async () => {
  const page = await openOn12();
  await moveGain(page, 13);
  await moveGain(page, 20);
  $('btn-redo').click();
  for (let i = 0; i < 6; i++) $('btn-undo').click();
  assert.equal($('btn-undo').disabled, true);
  assert.equal(gain(), String(decodeRecord(records[12]).modules[2].v[0]));
  $('btn-redo').click();
  assert.equal($('btn-redo').disabled, false);
});

test('Cmd+Z with nothing to undo, and Cmd+Shift+Z with nothing to redo, change nothing', async () => {
  const page = await openConnected();
  await select(page, 13);
  const before = $('chain').innerHTML;
  page.key(document.body, 'z', { metaKey: true });
  page.key(document.body, 'z', { metaKey: true, shiftKey: true });
  assert.equal($('chain').innerHTML, before);
});

test('Cmd+Z and Cmd+Shift+Z undo and redo in «Mandos», but not inside a text field', async () => {
  const page = await openOn12();
  const name = $('name').value,
    before = gain();
  await moveGain(page, 55);
  page.key(document.body, 'z', { metaKey: true });
  assert.equal(gain(), before);
  page.key(document.body, 'Z', { ctrlKey: true, shiftKey: true });
  assert.equal(gain(), '55');
  const ev = page.key($('name'), 'z', { metaKey: true });
  assert.equal(ev.defaultPrevented, false);
  assert.equal(page.key(document.body, 'z').defaultPrevented, false);
  assert.equal(page.key(document.body, 'z', { metaKey: true, altKey: true }).defaultPrevented, false);
  assert.equal($('name').value, name);
});

test('Restaurar goes back to what is saved in the slot, and can be undone', async () => {
  const page = await openOn12();
  await moveGain(page, 55);
  $('btn-revert').click();
  assert.equal(page.notice(), 'P012: restaurado a lo guardado en la pedalera (puedes deshacerlo).');
  assert.equal(hex(encodeRecord(decodeRecord(records[12]), 12)), hex(records[12]));
  assert.equal($('btn-write').disabled, true);
  assert.equal($('btn-write').title, 'Sin cambios: es idéntico a lo que ya está guardado en ese hueco');
  assert.equal($('btn-revert').disabled, true);
  $('btn-undo').click();
  assert.equal($('btn-write').disabled, false);
});

test('a name the pedal does not accept is flagged while typing', async () => {
  const page = await openOn12();
  page.input($('name'), 'Año');
  assert.equal(page.notice(), 'Nombre: máximo 14 caracteres ASCII (sin ñ ni acentos).');
  assert.equal(page.isWarn(), true);
  page.input($('name'), 'Mi_preset');
  assert.equal(page.notice(), 'Nombre: la app oficial rechaza el guion bajo.');
  page.input($('name'), '');
  assert.equal(page.notice(), 'Nombre: la app oficial rechaza el guion bajo.'); // an empty name is not flagged here
});

test('Guardar refuses an invalid name on the second click', async () => {
  const page = await openOn12();
  page.input($('name'), 'Año');
  $('btn-write').click();
  $('btn-write').click();
  await page.flush();
  assert.equal(page.notice(), 'Nombre: máximo 14 caracteres ASCII (sin ñ ni acentos).');
  page.input($('name'), '');
  $('btn-write').click();
  $('btn-write').click();
  await page.flush();
  assert.equal(page.notice(), 'El preset necesita nombre.');
});

test('the first click on Guardar asks for confirmation, and it is called off after 15 s', async () => {
  const page = await openOn12();
  page.input($('name'), 'Mio');
  $('btn-write').click();
  assert.equal($('btn-write').textContent, 'Confirmar: sobrescribir P012');
  const old = decodeRecord(records[12]).name.trim();
  assert.equal(
    page.notice(),
    `Se va a grabar 1 preset en la pedalera. Pulsa otra vez para confirmar:\nP012: «${old}» → «Mio» (con lo que ves en la mesa)`,
  );
  await page.advance(15000);
  assert.equal($('btn-write').textContent, 'Guardar en P012');
  assert.equal(page.notice(), '');
});

test('the second click writes the desk to its slot and keeps it as the last read', async () => {
  const page = await openOn12();
  const written = () => page.pedal.records[12] ?? [];
  page.input($('name'), 'Mio');
  $('btn-write').click();
  $('btn-write').click();
  await page.flush();
  assert.equal(page.notice(), 'P012 guardado en la pedalera.');
  assert.equal(decodeRecord(Uint8Array.from(written())).name, 'Mio');
  assert.equal(page.item('device-list', 12).textContent.replace(/\s+/g, ' ').trim(), 'P012Mio');
  assert.equal($('btn-write').disabled, true);
  assert.equal(page.stored('dnafx-ultima-lectura').presets[11].record, hex(written()));
});

test('when the pedal does not confirm the write, it says to read the presets again', async () => {
  const page = await openOn12();
  page.input($('name'), 'Otro');
  page.pedal.ackWrites = false;
  $('btn-write').click();
  $('btn-write').click();
  await page.advance(3000);
  assert.equal(page.notice(), 'La pedalera no confirmó el guardado de P012. Relee los presets para comprobarlo.');
  assert.equal(page.isWarn(), true);
});

test('Exportar .phb downloads the desk with a file name made of its name', async () => {
  const page = await openOn12();
  page.input($('name'), 'Mi/Preset*1');
  await page.click($('btn-export'));
  const [{ name, blob }] = page.downloads;
  assert.equal(name, 'MiPreset1.phb');
  const { preset } = phbToPreset(JSON.parse(await blob.text()));
  assert.equal(preset.name, 'Mi/Preset*1');
  page.input($('name'), '  ');
  await page.click($('btn-export'));
  assert.equal(page.downloads.at(-1)?.name, 'Preset.phb');
});

test('Space goes back to the preset selected before, but not in text fields or on repeat', async () => {
  const page = await openConnected();
  await select(page, 20);
  await select(page, 30);
  const ev = page.key(document.body, ' ');
  await page.flush();
  assert.equal(ev.defaultPrevented, true);
  assert.equal($('display').textContent, 'P020');
  page.key(document.body, ' ', { repeat: true });
  assert.equal($('display').textContent, 'P020');
  assert.equal(page.key($('name'), ' ').defaultPrevented, false);
  assert.equal(page.key(document.body, ' ', { shiftKey: true }).defaultPrevented, false);
  page.key(document.body, ' ');
  await page.flush();
  assert.equal($('display').textContent, 'P030');
});

test('Space does nothing outside «Mandos» and «Presets»', async () => {
  const page = await openOn12();
  one(document, 'button', '#tab-rhythm').click();
  assert.equal(page.key(document.body, ' ').defaultPrevented, false);
  assert.equal(page.key(document.body, 'z', { metaKey: true }).defaultPrevented, false);
});

test('Restaurar pressed while the presets are being read again does nothing', async () => {
  const page = await openOn12();
  await moveGain(page, 5);
  assert.equal($('btn-revert').disabled, false);
  $('btn-read').click();
  await page.flush();
  $('btn-revert').click(); // still enabled: the read emptied the lists
  assert.equal(gain(), '5');
  await page.advance(1500);
});
