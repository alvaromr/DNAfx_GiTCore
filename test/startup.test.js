// The page starting without the pedal: the factory presets, the repo list and every view ready.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, repoPhbFiles } from './page.js';

test('without the pedal or a last read, the lists show the 200 factory presets', async () => {
  const page = await openPage();
  const { $, listSlots } = page;
  assert.equal($('status').textContent, 'Desconectada · viendo los de fábrica');
  assert.equal($('status').className, 'pill ');
  assert.equal(
    page.notice(),
    'Sin pedalera: se ven los 200 presets de fábrica, solo para consultar. Al conectarla se cargan los tuyos.',
  );
  assert.equal(listSlots('device-list').length, 200);
  $('tab-grid').click();
  assert.equal(listSlots('preset-grid').length, 200);
  assert.equal(page.item('device-list', 12).textContent.replace(/\s+/g, ' ').trim(), 'P012Clean Pass');
});

test('the repo list shows every .phb of presets/ without its extension', async () => {
  const { $ } = await openPage();
  const names = [...$('repo-list').querySelectorAll('li')].map(li => li.textContent);
  assert.deepEqual(
    names,
    repoPhbFiles().map(f => f.replace(/\.phb$/, '')),
  );
  assert.equal($('grid-repo').children.length, names.length);
});

test('it fetches only the listing of presets/, the factory backup and whether the test riff is there', async () => {
  const page = await openPage();
  assert.deepEqual(page.server.requests.sort(), [
    '/dashboard/factory/dnafx-backup-de-fabrica.json',
    '/presets/',
    '/riff.wav',
  ]);
});

test('the desk starts empty, with no slot and every write button disabled', async () => {
  const { $ } = await openPage();
  assert.equal($('display').textContent, 'P---');
  assert.equal($('name').value, '');
  assert.equal($('chain').children.length, 10); // 9 blocks and the expression pedal
  for (const id of /** @type {const} */ ([
    'btn-read',
    'btn-backup',
    'btn-restore',
    'btn-write',
    'btn-undo',
    'btn-redo',
    'btn-revert',
  ])) {
    assert.equal($(id).disabled, true, id);
  }
  assert.equal($('btn-write').textContent, 'Guardar en slot');
});
