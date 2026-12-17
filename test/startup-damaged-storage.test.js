// What this browser kept is damaged: a last read that is not a valid backup and preferences that are not JSON. The
// page falls back to the factory presets and the defaults, and says so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, one } from './page.js';

const open = () =>
  openPage({
    storage: {
      'dnafx-ultima-lectura': { device: 'HB80', date: '2026-09-30T11:28:00.000Z', presets: [{ id: 1, record: '00' }] },
      'dnafx-favoritos': '{not json',
      'dnafx-grid': { mode: 'nope' },
    },
  });

test('a damaged last read is not used: the factory presets show, with a warning that says why', async () => {
  const page = await open();
  assert.equal(page.$('status').textContent, 'Desconectada · viendo los de fábrica');
  assert.equal(
    page.notice(),
    'No se pudo usar tu última lectura guardada en este navegador (está dañada): se ven los 200 presets de fábrica, solo para consultar. Al conectarla se cargan los tuyos.',
  );
  assert.equal(page.isWarn(), true);
  assert.ok(page.logLines().some(l => l.endsWith('! última lectura guardada dañada: registro 1 no válido')));
});

test('a damaged preference falls back to its default, and the USB log says so', async () => {
  const page = await open();
  const line = page.logLines().find(l => l.includes('dnafx-favoritos'));
  assert.match(line ?? '', /! no se pudo leer dnafx-favoritos de este navegador \(.+\): se usa el valor por defecto$/);
});

test('an unknown grid mode goes back to «Ganancia»', async () => {
  const { $ } = await open();
  $('tab-grid').click();
  assert.equal(one($('grid-modes'), 'button', '[aria-pressed=true]').textContent, 'Ganancia');
});

test('the factory view has no favourites', async () => {
  const page = await open();
  page.$('tab-grid').click();
  assert.equal(one(page.item('preset-grid', 1), 'button', '.fav').hidden, true);
});
