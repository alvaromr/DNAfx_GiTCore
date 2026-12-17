// The context menu of a preset (right click, or the Menu key) in the «Mandos» list and the «Presets» grid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, fakeServer, factoryRecords, one, all } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';
import { decodeRecord } from '../src/js/codec.js';

const records = factoryRecords();
/** The page with the pedal plugged in (on P001), not connected yet: the lists show the factory presets. The server has the owner's test riff. */
const open = () =>
  openPage({
    hid: new FakeHid({ pedal: new FakePedal({ records, current: 1 }) }),
    server: fakeServer({ files: { 'riff.wav': 'RIFF' } }),
  });
/** @typedef {Awaited<ReturnType<typeof open>>} Page */

/** @param {number} id */
const name = id => decodeRecord(records[id]).name.trim();
/** The menu, or null when it is closed. */
const menu = () => document.querySelector('.ctx');
/** The menu, which is open. */
const openedMenu = () => one(document, 'div', '.ctx');
const items = () =>
  all(openedMenu(), 'button').map(b => /** @type {[string, boolean]} */ ([b.textContent, b.disabled]));
/**
 * The menu of a slot opened with a right click, in the tab of the list; at 0, 0 it is the Menu key.
 * @param {Page} page @param {'device-list' | 'preset-grid'} listId @param {number} slot
 */
function openMenu(page, listId, slot, clientX = 300, clientY = 200) {
  page.$(listId === 'device-list' ? 'tab-editor' : 'tab-grid').click();
  const ev = Object.assign(new window.Event('contextmenu', { bubbles: true, cancelable: true }), { clientX, clientY });
  one(page.item(listId, slot), 'button').dispatchEvent(ev);
  return ev;
}
/** @param {Page} page @param {string} text */
const choose = async (page, text) => {
  const option = all(openedMenu(), 'button').find(b => b.textContent === text);
  assert.ok(option, `the menu has no «${text}»`);
  option.click();
  await page.flush();
};

test('without the pedal: no favourite in the factory view and no emptying', async () => {
  const page = await open();
  const ev = openMenu(page, 'device-list', 5);
  assert.equal(ev.defaultPrevented, true);
  assert.equal(openedMenu().getAttribute('role'), 'menu');
  assert.equal(openedMenu().getAttribute('aria-label'), `P005 ${name(5)}`);
  assert.equal(one(openedMenu(), 'p').textContent, `P005 · ${name(5)}`);
  assert.deepEqual(items(), [
    ['Seleccionar e ir a Presets', false],
    ['Seleccionar y escucharlo con el riff', false],
    ['Ver los parecidos', false],
    ['☆ Marcar como favorito', true],
    ['Comparar como A', false],
    ['Comparar como B', false],
    ['Comparar con el que editas', false],
    ['Exportar .phb', false],
    ['Vaciar el hueco…', true],
  ]);
  assert.equal(openedMenu().querySelectorAll('hr').length, 3);
  assert.equal(document.activeElement, one(openedMenu(), 'button'));
  assert.equal(openedMenu().style.left, '300px');
  assert.equal(openedMenu().style.top, '200px');
});

test('arrows move between the enabled options; Escape closes it and gives the focus back', async () => {
  const page = await open();
  const { focused } = page;
  openMenu(page, 'device-list', 5);
  page.key(focused(), 'ArrowDown');
  assert.equal(focused().textContent, 'Seleccionar y escucharlo con el riff');
  page.key(focused(), 'End');
  assert.equal(focused().textContent, 'Exportar .phb');
  page.key(focused(), 'ArrowDown');
  assert.equal(focused().textContent, 'Seleccionar e ir a Presets');
  page.key(focused(), 'ArrowUp');
  assert.equal(focused().textContent, 'Exportar .phb');
  page.key(focused(), 'Home');
  assert.equal(focused().textContent, 'Seleccionar e ir a Presets');
  assert.equal(page.key(focused(), 'x').defaultPrevented, false);
  page.key(focused(), 'Escape');
  assert.equal(menu(), null);
  assert.equal(focused(), one(page.item('device-list', 5), 'button'));
});

test('Tab closes it too; a click outside, scrolling, leaving the window or resizing close it', async () => {
  const page = await open();
  openMenu(page, 'device-list', 5);
  page.key(page.focused(), 'Tab');
  assert.equal(menu(), null);
  for (const close of [
    () => document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true })),
    () => document.dispatchEvent(new window.Event('scroll')),
    () => window.dispatchEvent(new window.Event('blur')),
    () => window.dispatchEvent(new window.Event('resize')),
  ]) {
    openMenu(page, 'device-list', 5);
    close();
    assert.equal(menu(), null);
  }
});

test('a click inside the menu does not close it before the option runs', async () => {
  const page = await open();
  openMenu(page, 'device-list', 5);
  one(openedMenu(), 'button').dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
  assert.notEqual(menu(), null);
});

test('with the Menu key it opens next to the preset', async () => {
  const page = await open();
  openMenu(page, 'device-list', 5, 0, 0);
  assert.equal(openedMenu().style.left, '12px');
  assert.equal(openedMenu().style.top, '8px');
});

test('a right click outside a preset is left to the browser', async () => {
  const page = await open();
  const ev = Object.assign(new window.Event('contextmenu', { bubbles: true, cancelable: true }), {
    clientX: 1,
    clientY: 1,
  });
  page.$('device-list').dispatchEvent(ev);
  assert.equal(ev.defaultPrevented, false);
});

test('«Seleccionar e ir a Presets» selects it and shows the grid', async () => {
  const page = await open();
  openMenu(page, 'device-list', 7);
  await choose(page, 'Seleccionar e ir a Presets');
  assert.equal(page.$('display').textContent, 'P007');
  assert.equal(page.$('panel-grid').hidden, false);
  assert.equal(menu(), null);
});

test('in the grid, «Seleccionar e ir a Mandos» selects it and shows the desk', async () => {
  const page = await open();
  openMenu(page, 'preset-grid', 8);
  assert.equal(items()[0][0], 'Seleccionar e ir a Mandos');
  await choose(page, 'Seleccionar e ir a Mandos');
  assert.equal(page.$('display').textContent, 'P008');
  assert.equal(page.$('panel-editor').hidden, false);
});

test('«Seleccionar y escucharlo con el riff» selects it and plays the riff', async () => {
  const page = await open();
  openMenu(page, 'device-list', 9);
  await choose(page, 'Seleccionar y escucharlo con el riff');
  assert.equal(page.$('display').textContent, 'P009');
  assert.equal(one(document, 'button', '.riff-toggle').textContent, '■ Parar riff');
});

test('«Ver los parecidos» selects it and colours the grid by similarity', async () => {
  const page = await open();
  const { $ } = page;
  openMenu(page, 'device-list', 10);
  await choose(page, 'Ver los parecidos');
  assert.equal($('panel-grid').hidden, false);
  assert.equal(one($('grid-modes'), 'button', '[aria-pressed=true]').textContent, 'Parecidos');
  assert.equal(one(page.item('preset-grid', 10), 'span', '.num').textContent, 'P010 · Muy parecido · 100 %');
});

test('«Comparar como A», «como B» and «con el que editas» choose what «Comparar» shows', async () => {
  const page = await open();
  const { $ } = page;
  openMenu(page, 'device-list', 11);
  await choose(page, 'Comparar como A');
  assert.equal($('cmp-a').value, 'p:11');
  assert.equal(
    page.notice(),
    `Comparar: A = P011 · ${name(11)} · B = ${$('cmp-b').selectedOptions[0].text}. Míralo en la pestaña «Comparar».`,
  );
  openMenu(page, 'device-list', 12);
  await choose(page, 'Comparar como B');
  assert.equal($('cmp-b').value, 'p:12');
  openMenu(page, 'device-list', 13);
  await choose(page, 'Comparar con el que editas');
  assert.equal($('cmp-a').value, 'cur');
  assert.equal($('cmp-b').value, 'p:13');
  assert.equal($('panel-compare').hidden, false);
});

test('«Exportar .phb» downloads that preset', async () => {
  const page = await open();
  openMenu(page, 'device-list', 14);
  await choose(page, 'Exportar .phb');
  assert.equal(page.downloads.at(-1)?.name, `${name(14).replace(/[^A-Za-z0-9 -]/g, '')}.phb`);
});

test('with the pedal: favourites and «Vaciar el hueco…», which arms the trash', async () => {
  const page = await open();
  await page.connect();
  openMenu(page, 'preset-grid', 15);
  await choose(page, '☆ Marcar como favorito');
  openMenu(page, 'preset-grid', 15);
  assert.equal(items()[3][0], '★ Quitar de favoritos');
  await choose(page, 'Vaciar el hueco…');
  assert.equal(one(page.item('preset-grid', 15), 'button', '.trash').textContent, '¿Vaciar?');
});

test('a slot brought from the repo or emptied in a pending reorder: it compares and exports what it will hold', async () => {
  const page = await open();
  await page.connect();
  const { state } = await page.module('state.js');
  one(page.item('device-list', 16), 'button', '.trash').click(); // armed, not written: no reorder yet
  await page.advance(15000);
  // a pending reorder: P017 emptied
  one(page.item('device-list', 18), 'button').focus();
  page.key(page.focused(), 'ArrowDown', { altKey: true });
  one(page.item('device-list', 17), 'button', '.trash').click();
  await page.flush();
  openMenu(page, 'device-list', 17);
  assert.deepEqual(
    items()
      .filter(([t]) => t.startsWith('Comparar'))
      .map(([, d]) => d),
    [true, true, true],
  );
  await choose(page, 'Seleccionar e ir a Presets');
  assert.equal(page.$('name').value, 'Empty'.padEnd(14));
  assert.ok(state.device);
});
