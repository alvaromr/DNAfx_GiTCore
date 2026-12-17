// The page's shared pieces: tabs (ARIA pattern) and tooltips on hover and keyboard focus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, one, all } from './page.js';
/** @import { PageId } from '../src/js/ui.js' */

const logTab = () => one(document, 'button', '#tab-log'); // the code does not look it up by id
const tabs = () => all(document, 'button', '[role=tab]');
const shown = () => tabs().find(t => t.getAttribute('aria-selected') === 'true')?.id;
const tip = () => one(document, 'div', '#tip');
/** The panel a tab shows. @param {HTMLElement} tab */
const panel = tab => /** @type {PageId} */ (tab.getAttribute('aria-controls'));

test('one tab is selected at a time, and only its panel shows', async () => {
  const { $ } = await openPage();
  $('tab-grid').click();
  assert.equal(shown(), 'tab-grid');
  assert.deepEqual(
    tabs().map(t => [t.tabIndex, $(panel(t)).hidden]),
    [
      [-1, true],
      [0, false],
      [-1, true],
      [-1, true],
      [-1, true],
      [-1, true],
      [-1, true],
    ],
  );
});

test('←/→ move between tabs, wrapping around; Home and End go to the first and last', async () => {
  const page = await openPage();
  const { $ } = page;
  $('tab-grid').click();
  page.key($('tab-grid'), 'ArrowRight');
  assert.equal(shown(), 'tab-compare');
  assert.equal(document.activeElement, $('tab-compare'));
  page.key($('tab-compare'), 'End');
  assert.equal(shown(), 'tab-log');
  page.key(logTab(), 'ArrowRight');
  assert.equal(shown(), 'tab-editor');
  page.key($('tab-editor'), 'ArrowLeft');
  assert.equal(shown(), 'tab-log');
  page.key(logTab(), 'Home');
  assert.equal(shown(), 'tab-editor');
  assert.equal(page.key($('tab-editor'), 'Enter').defaultPrevented, false);
});

test('«Tráfico USB» scrolls to the last line when shown', async () => {
  const { $ } = await openPage();
  $('panel-log').scrollTop = 0;
  logTab().click();
  assert.equal($('panel-log').scrollTop, $('panel-log').scrollHeight);
});

test('hovering an element with help shows its tooltip after 350 ms', async () => {
  const page = await openPage();
  const b = page.$('btn-connect');
  b.dispatchEvent(new window.Event('pointerover', { bubbles: true }));
  assert.equal(tip().hidden, true);
  await page.advance(350);
  assert.equal(tip().hidden, false);
  assert.equal(tip().getAttribute('role'), 'tooltip');
  assert.equal(tip().textContent, b.dataset.tip);
  assert.equal(tip().style.left, '8px');
  b.dispatchEvent(new window.Event('pointerover', { bubbles: true })); // the same element: it stays
  assert.equal(tip().hidden, false);
});

test('the tooltip hides when leaving, pressing, scrolling, losing focus or pressing Escape', async () => {
  const page = await openPage();
  const b = page.$('btn-connect');
  for (const hide of [
    () => document.dispatchEvent(new window.Event('pointerleave')),
    () => document.dispatchEvent(new window.Event('pointerdown')),
    () => window.dispatchEvent(new window.Event('scroll')),
    () => document.dispatchEvent(new window.Event('focusout')),
    () => page.key(document.body, 'Escape'),
  ]) {
    b.dispatchEvent(new window.Event('pointerover', { bubbles: true }));
    await page.advance(350);
    hide();
    assert.equal(tip().hidden, true);
  }
  page.key(document.body, 'a');
  assert.equal(tip().hidden, true);
});

test('hovering something without help shows nothing', async () => {
  const page = await openPage();
  document.body.dispatchEvent(new window.Event('pointerover', { bubbles: true }));
  await page.advance(350);
  assert.equal(tip().hidden, true);
});

test('keyboard focus shows the tooltip at once, above the element when it does not fit below', async () => {
  const { $ } = await openPage();
  const b = $('btn-connect');
  b.getBoundingClientRect = () => new window.DOMRect(600, 780, 100, 20);
  b.focus();
  assert.equal(tip().hidden, false);
  assert.equal(tip().style.top, '772px');
  b.blur();
  b.getBoundingClientRect = () => new window.DOMRect(600, 10, 100, 20);
  b.focus();
  assert.equal(tip().style.top, '38px');
  assert.equal(tip().style.left, '650px');
  $('name').focus(); // its help is on the field itself
  assert.equal(tip().textContent, $('name').dataset.tip);
  $('filter').focus(); // no help: hidden
  assert.equal(tip().hidden, true);
});

test('a confirmation lists at most 12 slots and says how many more', async () => {
  const page = await openPage();
  const { confirmNotice } = await page.module('ui.js');
  confirmNotice(
    'Prueba.',
    Array.from({ length: 14 }, (_, i) => [i + 1, i ? 'Antes' : null, 'Después', i === 1 ? 'nota' : '']),
  );
  const lines = page.notice().split('\n');
  assert.equal(lines[0], 'Prueba. Pulsa otra vez para confirmar:');
  assert.equal(lines[1], 'P001: «vacío» → «Después»');
  assert.equal(lines[2], 'P002: «Antes» → «Después» (nota)');
  assert.equal(lines.length, 14);
  assert.equal(lines.at(-1), '…y 2 más.');
});

test('an element the page does not have, or with another tag, and a value that is not there fail loudly', async () => {
  const page = await openPage();
  const { $, must } = await page.module('ui.js');
  const display = $('display');
  const other = page.document.createElement('div');
  other.id = 'display';
  display.replaceWith(other);
  assert.throws(() => $('display'), { message: 'index.html has no <span id="display">' });
  other.replaceWith(display);
  assert.equal($('display'), display);
  assert.throws(() => must(null), { message: 'a value the dashboard built itself is missing' });
  assert.equal(must(0), 0);
});

test('slot labels and counts', async () => {
  const page = await openPage();
  const { slotLabel, count } = await page.module('ui.js');
  assert.deepEqual(
    [slotLabel(null), slotLabel(undefined), slotLabel(7), slotLabel(200)],
    ['P---', 'P---', 'P007', 'P200'],
  );
  assert.deepEqual([count(1, 'preset'), count(0, 'preset'), count(2, 'hueco')], ['1 preset', '0 presets', '2 huecos']);
});
