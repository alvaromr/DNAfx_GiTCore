// The pending changes of a reorder: the bar that counts them, «Aplicar» (two clicks), «Descartar», and emptying a slot
// with the trash, alone or with a pending reorder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { one, all } from './page.js';
import { decodeRecord, encodeRecord, EMPTY_PRESET, hex } from '../src/js/codec.js';
import { $ } from '../src/js/ui.js';
import {
  records,
  openConnected,
  name,
  button,
  shown,
  tag,
  trash,
  star,
  pending,
  apply,
  dragEvent,
  transfer,
  drag,
  planSome,
} from './reorder-page.js';

test('the trash joins a pending reorder', async () => {
  const page = await openConnected();
  await drag(page, 'device-list', { 'text/x-dnafx-slot': '5' }, 2, 0.9);
  trash(page, 40).click();
  await page.flush();
  assert.equal(tag(page, 'device-list', 40), 'vaciado');
  assert.equal(shown(page, 'device-list', 40), 'Empty');
});

test('the first click on Aplicar lists the slots that change and arms it', async () => {
  const page = await openConnected();
  await planSome(page);
  apply().click();
  const n = Number(pending()[0][1].split(' ')[0]);
  assert.deepEqual(
    all(document, 'button', '.plan-apply').map(b => b.textContent),
    [`Confirmar: grabar ${n}`, `Confirmar: grabar ${n}`],
  );
  assert.match(
    page.notice(),
    new RegExp(
      `^Reordenar: grabar ${n} huecos\\. Pulsa otra vez para confirmar:\\nP003: «${name(3)}» → «${name(5)}» \\(viene de P005\\)\\n`,
    ),
  );
  assert.match(page.notice(), /P007: «.*» → «EXP GAIN» \(del repo: EXP GAIN\.phb\)/);
  assert.match(page.notice(), /P012: «.*» → «.*» \(copia de P010\)/);
  assert.match(page.notice(), /\n…y \d+ más\.$/);
});

test('changing the order after the first click disarms it', async () => {
  const page = await openConnected();
  await planSome(page);
  apply().click();
  trash(page, 41).click();
  await page.flush();
  assert.equal(apply().textContent, 'Aplicar');
  assert.equal(page.notice(), '');
});

test('the confirmation is called off after 15 s', async () => {
  const page = await openConnected();
  await planSome(page);
  apply().click();
  await page.advance(15000);
  assert.equal(apply().textContent, 'Aplicar');
  assert.equal(page.notice(), '');
});

test('Descartar undoes every pending change without touching the pedal', async () => {
  const page = await openConnected();
  await planSome(page);
  one(document, 'button', '.plan-discard').click();
  await page.flush();
  assert.deepEqual(pending()[0], [true, '0 huecos cambian']);
  assert.equal(tag(page, 'device-list', 3), undefined);
  assert.equal(page.pedal.sent(0xc3).length, 0);
});

test('the second click on Aplicar writes the slots that change; the stars go with their presets', async () => {
  const page = await openConnected();
  star(page, 5);
  star(page, 9);
  await drag(page, 'device-list', { 'text/x-dnafx-slot': '5' }, 2, 0.9);
  await drag(page, 'device-list', { 'text/x-dnafx-slot': '9' }, 50, 0.5);
  apply().click();
  apply().click();
  await page.flush();
  assert.equal(page.notice(), 'Reordenar: grabado y confirmado por la pedalera (4 presets).');
  const written = page.pedal.sent(0xc3);
  assert.deepEqual(
    written.map(r => r[0]),
    [3, 4, 5, 50],
  );
  const moved = Uint8Array.from(records[5]);
  moved[0] = 3;
  assert.equal(hex(written[0]), hex(moved)); // the same bytes, with the new slot
  assert.deepEqual(page.stored('dnafx-favoritos'), { 3: name(5), 9: name(9), 50: name(9) });
  assert.deepEqual(pending()[0], [true, '0 huecos cambian']);
});

test('the trash alone asks for a second click, then empties the slot and drops its star', async () => {
  const page = await openConnected();
  star(page, 9);
  trash(page, 9).click();
  await page.flush();
  assert.equal(trash(page, 9).textContent, '¿Vaciar?');
  assert.equal(trash(page, 9).classList.contains('armed'), true);
  assert.equal(
    page.notice(),
    `Se va a vaciar 1 preset de la pedalera. Pulsa otra vez para confirmar:\nP009: «${name(9)}» → «Empty» (todos los bloques apagados)`,
  );
  trash(page, 9).click();
  await page.flush();
  assert.equal(page.notice(), 'Vaciar P009: grabado y confirmado por la pedalera (1 preset).');
  assert.equal(hex(page.pedal.records[9] ?? []), hex(encodeRecord(EMPTY_PRESET, 9)));
  assert.equal(page.stored('dnafx-favoritos')[9], undefined);
});

test('an armed trash is disarmed after 15 s', async () => {
  const page = await openConnected();
  trash(page, 11).click();
  await page.advance(15000);
  assert.equal(trash(page, 11).textContent, '');
  assert.equal(page.notice(), '');
});

test('showing «Presets» leaves an armed trash of the list armed, and it is still disarmed after 15 s', async () => {
  const page = await openConnected();
  trash(page, 11).click();
  $('tab-grid').click();
  $('tab-editor').click();
  assert.equal(trash(page, 11).textContent, '¿Vaciar?');
  await page.advance(15000);
  assert.equal(trash(page, 11).textContent, '');
  assert.equal(page.notice(), '');
});

test('a trash armed in the grid stays armed after a visit to «Mandos» that changes nothing', async () => {
  const page = await openConnected();
  $('tab-grid').click();
  const gridTrash = () => one(page.item('preset-grid', 11), 'button', '.trash');
  gridTrash().click();
  $('tab-editor').click();
  $('tab-grid').click();
  assert.equal(gridTrash().textContent, '¿Vaciar?');
  await page.advance(15000);
  assert.equal(gridTrash().textContent, '');
  assert.equal(page.notice(), '');
});

test('a change made in «Mandos» disarms a trash armed in the grid, as if the grid were shown', async () => {
  const page = await openConnected();
  $('tab-grid').click();
  one(page.item('preset-grid', 11), 'button', '.trash').click();
  $('tab-editor').click();
  await page.click(button(page, 'device-list', 30));
  $('tab-grid').click();
  assert.equal(one(page.item('preset-grid', 11), 'button', '.trash').textContent, '');
});

test('emptying a slot that is not a favourite keeps the favourites', async () => {
  const page = await openConnected();
  star(page, 5);
  const favs = page.storage.getItem('dnafx-favoritos');
  trash(page, 11).click();
  trash(page, 11).click();
  await page.flush();
  assert.equal(page.storage.getItem('dnafx-favoritos'), favs);
});

test('a reorder whose writes fail keeps the favourites where they were', async () => {
  const page = await openConnected();
  star(page, 3);
  const favs = page.storage.getItem('dnafx-favoritos');
  await drag(page, 'device-list', { 'text/x-dnafx-slot': '3' }, 1, 0.1);
  page.pedal.ackWrites = false;
  apply().click();
  apply().click();
  await page.advance(3000);
  assert.match(page.notice(), /^Reordenar: la pedalera no confirmó P001/);
  assert.equal(page.storage.getItem('dnafx-favoritos'), favs);
});

test('one pending change is said in the singular; the slot from the repo compares as that file and is written', async () => {
  const page = await openConnected();
  await drag(page, 'device-list', { 'text/x-dnafx-file': 'EXP GAIN.phb' }, 90, 0.5);
  assert.deepEqual(pending()[0], [false, '1 hueco cambia']);
  const ev = Object.assign(new window.Event('contextmenu', { bubbles: true, cancelable: true }), {
    clientX: 5,
    clientY: 5,
  });
  button(page, 'device-list', 90).dispatchEvent(ev);
  const asA = all(document, 'button', '.ctx button').find(b => b.textContent === 'Comparar como A');
  assert.ok(asA);
  asA.click();
  assert.equal($('cmp-a').value, 'f:EXP GAIN.phb');
  $('tab-grid').click();
  button(page, 'preset-grid', 89).focus();
  page.key(page.focused(), 'ArrowRight'); // onto the slot from the repo: loaded, the pedal does not change
  await page.flush();
  assert.equal($('name').value, 'EXP GAIN');
  apply().click();
  apply().click();
  await page.flush();
  const [written] = page.pedal.sent(0xc3);
  assert.equal(written[0], 90);
  assert.equal(decodeRecord(Uint8Array.from(written)).name, 'EXP GAIN');
});

test('without the pedal the bar of pending changes cannot apply them', async () => {
  const page = await openConnected();
  await drag(page, 'device-list', { 'text/x-dnafx-slot': '3' }, 1, 0.1);
  page.hid.unplug();
  await page.flush();
  assert.equal(apply().disabled, true);
  assert.equal(apply().title, 'Conecta la pedalera para grabar');
  const over = dragEvent('dragover', transfer({ 'text/x-dnafx-slot': '1' }), 100, 10);
  $('device-list').dispatchEvent(over);
  assert.equal(over.defaultPrevented, false);
  assert.equal(page.key(button(page, 'device-list', 5), 'ArrowDown', { altKey: true }).defaultPrevented, false);
});

test('a new read discards a pending reorder', async () => {
  const page = await openConnected();
  await drag(page, 'device-list', { 'text/x-dnafx-slot': '3' }, 1, 0.1);
  await page.connect();
  assert.deepEqual(pending()[0], [true, '0 huecos cambian']);
});
