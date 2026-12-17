// The page loads without the pedal, with what this browser kept: the last read, the favourites, the grid's colours
// and filters, the expression pedal hidden and the last known SYSTEM settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, factoryRecords, one, all } from './page.js';
import { hex } from '../src/js/codec.js';

const records = factoryRecords();
records[2][1] = 'Z'.charCodeAt(0); // renamed: «Tuyo»
records[3][40] ^= 1; // same name, other settings: «Fábrica retocado»
const lastRead = {
  device: 'HB80',
  date: '2026-09-30T11:28:00.000Z',
  presets: records.filter(Boolean).map(r => ({ id: r[0], record: hex(r) })),
};
const open = () =>
  openPage({
    storage: {
      'dnafx-ultima-lectura': lastRead,
      'dnafx-favoritos': { 3: String.fromCharCode(...records[3].slice(1, 15)).trim() },
      'dnafx-grid': {
        mode: 'origin',
        filters: { origin: ['Tuyo', 'Fábrica retocado'], none: ['x'], bogus: ['x'] },
        hide: true,
      },
      'dnafx-exp': 0,
      'dnafx-system': [[12], [5], [0, 1], [0]],
    },
  });

test('the lists show the last read, only to look at it', async () => {
  const page = await open();
  assert.equal(page.$('status').textContent, 'Desconectada · última lectura 30/9, 13:28'); // es-ES writes the month so
  assert.equal(
    page.notice(),
    'Sin pedalera: ves tu última lectura (30/9, 13:28), solo para consultar. Al conectarla se vuelve a leer.',
  );
  assert.equal(page.listSlots('device-list').length, 200);
});

test('the grid keeps its mode, its filters and «Ocultar el resto»; filters of unknown modes are dropped', async () => {
  const page = await open();
  const { $ } = page;
  $('tab-grid').click();
  assert.equal(one($('grid-modes'), 'button', '[aria-pressed=true]').textContent, 'Origen');
  assert.equal($('grid-hide').checked, true);
  assert.deepEqual(page.listSlots('preset-grid'), [2, 3]);
  assert.deepEqual(
    [...$('grid-legend').querySelectorAll('button')].map(b => [
      b.dataset.cat,
      b.getAttribute('aria-pressed'),
      b.textContent,
    ]),
    [
      ['De fábrica', 'false', 'De fábrica198'],
      ['Fábrica retocado', 'true', 'Fábrica retocado1'],
      ['Tuyo', 'true', 'Tuyo1'],
    ],
  );
  assert.equal(one($('grid-legend'), 'span', '.matches').textContent, '2 de 200 coinciden');
  assert.equal($('grid-clear').hidden, false);
});

test('the favourite keeps its star', async () => {
  const page = await open();
  page.$('tab-grid').click();
  const star = one(page.item('preset-grid', 3), 'button', '.fav');
  assert.equal(star.textContent, '★');
  assert.equal(star.getAttribute('aria-pressed'), 'true');
});

test('the expression pedal block stays hidden', async () => {
  const page = await open();
  assert.equal(page.$('chain').children.length, 9);
  assert.deepEqual(
    all(document, 'input', '.exp-toggle').map(c => c.checked),
    [false, false],
  );
});

test('the SYSTEM settings show the last known values, in italics until confirmed', async () => {
  const page = await open();
  const rows = [...page.$('system').children];
  assert.deepEqual(
    rows.map(r => r.classList.contains('stale')),
    [true, true, true, true],
  );
  assert.deepEqual(
    rows.map(r => r.querySelector('output')?.textContent ?? one(r, 'select').value),
    ['+1,5 dB', '5', '0,1', '−∞ dB'],
  );
});
