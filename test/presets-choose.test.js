// Choosing presets in the list of «Mandos» and the grid of «Presets» with the pedal connected: the list follows the
// chosen preset, the repo list, and moving around the grid with the keyboard and double click.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repoPhbFiles, one, all } from './page.js';
import { $ } from '../src/js/ui.js';
import { openConnected, openGrid, card } from './presets-page.js';

test('a preset chosen out of view of the list is brought to its middle; one in view leaves it still', async t => {
  const page = await openConnected();
  const proto = window.HTMLElement.prototype;
  /** @type {[slot: string | undefined, options: unknown][]} */
  const scrolled = [];
  let itemTop = 900;
  t.mock.method(
    proto,
    'getBoundingClientRect',
    /** @this {HTMLElement} */ function () {
      return this.tagName === 'ASIDE' ? new window.DOMRect(0, 0, 260, 800) : new window.DOMRect(0, itemTop, 260, 20);
    },
  );
  t.mock.method(
    proto,
    'scrollIntoView',
    /** @this {HTMLElement} @param {unknown} options */ function (options) {
      scrolled.push([this.closest('li')?.dataset.slot, options]);
    },
  );
  page.pedal.report(0x16, [150]);
  await page.flush();
  itemTop = 100;
  page.pedal.report(0x16, [151]);
  await page.flush();
  assert.deepEqual(scrolled, [['150', { block: 'center' }]]);
});

test('clicking a repo preset loads it on the desk over the selected slot', async () => {
  const page = await openConnected();
  const [file] = repoPhbFiles();
  page.pedal.report(0x16, [5]);
  await page.flush();
  const repo = all($('repo-list'), 'button').find(b => b.textContent === file.replace(/\.phb$/, ''));
  assert.ok(repo);
  repo.click();
  await page.flush();
  assert.equal(page.notice(), `${file} cargado. Para que quede en la pedalera, pulsa «Guardar en P005».`);
  assert.equal(one($('repo-list'), 'button').draggable, true);
});

test('arrow keys in «Presets» change the preset, one card or one row; only the last one goes to the pedal', async () => {
  const page = await openGrid();
  const { pedal, focused } = page;
  const b = one(card(page, 10), 'button');
  b.focus();
  page.key(b, 'ArrowRight');
  assert.equal($('display').textContent, 'P011');
  page.key(focused(), 'ArrowDown');
  assert.equal($('display').textContent, 'P015');
  page.key(focused(), 'ArrowUp');
  page.key(focused(), 'ArrowLeft');
  assert.equal($('display').textContent, 'P010');
  assert.equal(focused(), one(card(page, 10), 'button'));
  const sends = pedal.sent(0x96).length;
  await page.advance(120);
  assert.deepEqual(pedal.sent(0x96).slice(sends), [[10]]);
});

test('arrow keys do nothing past the edges, with modifiers or in form fields', async () => {
  const page = await openGrid();
  const { focused } = page;
  one(card(page, 1), 'button').focus();
  page.key(focused(), 'ArrowLeft');
  assert.equal(page.key(focused(), 'ArrowUp').defaultPrevented, false);
  assert.equal(page.key(focused(), 'ArrowRight', { shiftKey: true }).defaultPrevented, false);
  assert.equal(page.key($('grid-filter'), 'ArrowRight').defaultPrevented, false);
  assert.equal(page.key(focused(), 'a').defaultPrevented, false);
});

test('with the focus outside the grid, an arrow starts from the selected card', async () => {
  const page = await openGrid();
  await page.click(one(card(page, 10), 'button'));
  document.body.focus();
  page.key(document.body, 'ArrowRight');
  assert.equal($('display').textContent, 'P011'); // after P010, still selected
});

test('Space in «Presets» goes back to the preset selected before and brings its card into view', async t => {
  const page = await openGrid();
  /** @type {[slot: string | undefined, options: unknown][]} */
  const scrolled = [];
  t.mock.method(
    window.HTMLElement.prototype,
    'scrollIntoView',
    /** @this {HTMLElement} @param {unknown} options */ function (options) {
      scrolled.push([this.closest('li')?.dataset.slot, options]);
    },
  );
  await page.click(one(card(page, 20), 'button'));
  await page.click(one(card(page, 30), 'button'));
  page.key(document.body, ' ');
  await page.flush();
  assert.equal($('display').textContent, 'P020');
  assert.deepEqual(scrolled.at(-1), ['20', { block: 'nearest' }]);
});

test('double click on a card opens it in «Mandos»', async () => {
  const page = await openGrid();
  one(card(page, 3), 'button').dispatchEvent(new window.Event('dblclick', { bubbles: true }));
  assert.equal($('panel-editor').hidden, false);
});

test('arrows do nothing when «Presets» is not shown', async () => {
  const page = await openConnected();
  assert.equal(page.key(document.body, 'ArrowRight').defaultPrevented, false);
});
