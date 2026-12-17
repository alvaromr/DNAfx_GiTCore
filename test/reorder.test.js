// Reordering the pedal by hand: dragging in the list and the grid, Alt+arrows and bringing .phb presets from the repo.
// Nothing is written until «Aplicar» (reorder-apply.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { one } from './page.js';
import { $ } from '../src/js/ui.js';
import { openConnected, name, button, shown, tag, pending, layout, transfer, dragEvent, drag } from './reorder-page.js';

test('dragging a preset sets its slot in the transfer', async () => {
  const page = await openConnected();
  const dt = transfer({});
  button(page, 'device-list', 3).dispatchEvent(dragEvent('dragstart', dt, 0, 0));
  assert.deepEqual(dt.data, { 'text/x-dnafx-slot': '3' });
  assert.equal(dt.effectAllowed, 'copyMove');
  const repo = transfer({});
  one($('repo-list'), 'button').dispatchEvent(dragEvent('dragstart', repo, 0, 0));
  assert.match(repo.data['text/x-dnafx-file'], /\.phb$/);
});

test('dropping P005 between P002 and P003 moves it to P003; the others shift and nothing is written yet', async () => {
  const page = await openConnected();
  const { over } = await drag(page, 'device-list', { 'text/x-dnafx-slot': '5' }, 2, 0.9);
  assert.equal(over.defaultPrevented, true);
  assert.equal(over.dataTransfer.dropEffect, 'move');
  assert.equal(shown(page, 'device-list', 3), name(5));
  assert.equal(tag(page, 'device-list', 3), 'antes P005');
  assert.equal(tag(page, 'device-list', 4), 'antes P003');
  assert.equal(tag(page, 'device-list', 2), undefined);
  assert.deepEqual(pending(), [
    [false, '3 huecos cambian'],
    [false, '3 huecos cambian'],
  ]);
  assert.equal(page.pedal.sent(0xc3).length, 0);
});

test('dropping on the centre of a slot replaces it with a copy', async () => {
  const page = await openConnected();
  const { over, label } = await drag(page, 'preset-grid', { 'text/x-dnafx-slot': '10' }, 12, 0.5);
  assert.equal(over.dataTransfer.dropEffect, 'copy');
  assert.equal(label, 'Sustituir por una copia');
  assert.equal(shown(page, 'preset-grid', 12), name(10));
  assert.equal(tag(page, 'preset-grid', 12), 'copia de P010');
  assert.deepEqual(pending()[0], [false, '1 hueco cambia']);
});

test('dropping far from any slot, or something that is not a preset, does nothing', async () => {
  await openConnected();
  layout();
  const far = dragEvent('dragover', transfer({ 'text/x-dnafx-slot': '1' }), 100, 9000);
  $('device-list').dispatchEvent(far);
  assert.equal(far.defaultPrevented, false);
  const drop = dragEvent('drop', transfer({ 'text/x-dnafx-slot': '1' }), 100, 9000);
  $('device-list').dispatchEvent(drop);
  assert.equal(drop.defaultPrevented, false);
  const text = dragEvent('dragover', transfer({ 'text/plain': 'x' }), 100, 10);
  $('device-list').dispatchEvent(text);
  assert.equal(text.defaultPrevented, false);
  assert.deepEqual(pending()[0], [true, '0 huecos cambian']);
});

test('the slot pointed at is marked while dragging, and unmarked when leaving the list or ending the drag', async () => {
  const page = await openConnected();
  layout();
  const dt = transfer({ 'text/x-dnafx-slot': '1' });
  $('device-list').dispatchEvent(dragEvent('dragover', dt, 100, 20 * 6 + 2));
  assert.equal(page.item('device-list', 7).classList.contains('drop-before'), true);
  $('device-list').dispatchEvent(dragEvent('dragover', dt, 100, 20 * 6 + 3));
  $('device-list').dispatchEvent(dragEvent('dragover', dt, 100, 20 * 6 + 18));
  assert.equal(page.item('device-list', 7).classList.contains('drop-after'), true);
  $('device-list').dispatchEvent(dragEvent('dragleave', dt, 100, 50));
  assert.equal(page.item('device-list', 7).classList.contains('drop-after'), true);
  $('device-list').dispatchEvent(dragEvent('dragleave', dt, 0, 50));
  assert.equal(page.item('device-list', 7).classList.contains('drop-after'), false);
  $('device-list').dispatchEvent(dragEvent('dragover', dt, 100, 20 * 6 + 10));
  document.dispatchEvent(new window.Event('dragend'));
  assert.equal(page.item('device-list', 7).classList.contains('drop-replace'), false);
});

test('a repo .phb dropped between two slots is inserted, shifting the next ones up to the first empty slot', async () => {
  const page = await openConnected();
  const before = shown(page, 'device-list', 7);
  await drag(page, 'device-list', { 'text/x-dnafx-file': 'EXP GAIN.phb' }, 6, 0.95);
  assert.equal(shown(page, 'device-list', 7), 'EXP GAIN');
  assert.equal(tag(page, 'device-list', 7), 'del repo');
  assert.equal(shown(page, 'device-list', 8), before); // P008 was empty: it absorbs the shift
  assert.equal(shown(page, 'device-list', 9), name(9));
});

test('a repo .phb dropped on a slot replaces it', async () => {
  const page = await openConnected();
  const { over, label } = await drag(page, 'device-list', { 'text/x-dnafx-file': 'EXP GAIN.phb' }, 20, 0.5);
  assert.equal(over.dataTransfer.dropEffect, 'copy');
  assert.equal(label, 'Sustituir');
  assert.equal(shown(page, 'device-list', 20), 'EXP GAIN');
});

test('inserting with no empty slot after it warns that P200 will be lost', async () => {
  const page = await openConnected();
  await drag(page, 'device-list', { 'text/x-dnafx-file': 'EXP GAIN.phb' }, 150, 0.05);
  assert.equal(
    page.notice(),
    `No hay ningún hueco vacío detrás de P150: al aplicar se pierde «${name(200)}», que estaba en P200.`,
  );
  assert.equal(page.isWarn(), true);
});

test('Alt+arrows move a preset one slot, and the focus follows it', async () => {
  const page = await openConnected();
  const b = button(page, 'device-list', 30);
  b.focus();
  const ev = page.key(b, 'ArrowDown', { altKey: true });
  assert.equal(ev.defaultPrevented, true);
  assert.equal(shown(page, 'device-list', 31), name(30));
  assert.equal(page.focused(), button(page, 'device-list', 31));
  page.key(page.focused(), 'ArrowUp', { altKey: true });
  assert.equal(shown(page, 'device-list', 30), name(30));
  assert.equal(page.key(button(page, 'device-list', 1), 'ArrowUp', { altKey: true }).defaultPrevented, false);
  assert.equal(page.key(button(page, 'device-list', 200), 'ArrowRight', { altKey: true }).defaultPrevented, false);
  assert.equal(page.key(button(page, 'device-list', 5), 'Enter', { altKey: true }).defaultPrevented, false);
});

test('a moved preset that does not change anything is not a pending change', async () => {
  const page = await openConnected();
  button(page, 'device-list', 60).focus();
  page.key(page.focused(), 'ArrowDown', { altKey: true });
  page.key(page.focused(), 'ArrowUp', { altKey: true });
  assert.deepEqual(pending()[0], [true, '0 huecos cambian']);
});

test('dropping a preset on itself changes nothing', async () => {
  const page = await openConnected();
  await drag(page, 'device-list', { 'text/x-dnafx-slot': '70' }, 70, 0.5);
  await drag(page, 'device-list', { 'text/x-dnafx-slot': '70' }, 70, 0.1);
  assert.deepEqual(pending()[0], [true, '0 huecos cambian']);
});

test('a repo .phb with problems warns about them when dropped', async () => {
  const page = await openConnected();
  await drag(page, 'device-list', { 'text/x-dnafx-file': 'Imposible.phb' }, 95, 0.5);
  assert.equal(page.notice(), 'Imposible.phb no se carga: AMP TYPE 70 no existe en la HB80.');
  assert.deepEqual(pending()[0], [true, '0 huecos cambian']); // nothing joins the plan
  await drag(page, 'device-list', { 'text/x-dnafx-file': 'Raro.phb' }, 95, 0.5);
  assert.equal(page.notice(), 'Raro.phb: preset de HB100.');
  assert.equal(page.isWarn(), true);
});
