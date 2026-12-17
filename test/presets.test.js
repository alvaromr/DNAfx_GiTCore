// The preset list of «Mandos» and the grid of «Presets» with the pedal connected: filters, colour modes and their
// legend, and favourites. Choosing presets in them: presets-choose.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { one, all } from './page.js';
import { decodeRecord } from '../src/js/codec.js';
import { gainCategory } from '../src/js/analysis.js';
import { $ } from '../src/js/ui.js';
import { records, openConnected, openGrid, card } from './presets-page.js';
/** @import { Page } from './presets-page.js' */

/** @param {number} id */
const names = id => decodeRecord(records[id]).name.trim();
/** The legend: [category, count] of each of its buttons. */
const legend = () =>
  all($('grid-legend'), 'button').map(
    b => /** @type {[string | undefined, number]} */ ([b.dataset.cat, Number(one(b, 'span', '.count').textContent)]),
  );
/** @param {Page} page @param {string} label */
const mode = async (page, label) => {
  const button = all($('grid-modes'), 'button').find(b => b.textContent === label);
  assert.ok(button, `no colour mode is called ${label}`);
  button.click();
  await page.flush();
};
/** @param {Page} page @param {number} slot */
const star = (page, slot) => one(card(page, slot), 'button', '.fav');
/** The cards the grid does not dim. */
const undimmed = () => all($('preset-grid'), 'li', ':scope > li').filter(li => !li.classList.contains('dim'));
/** The grid filtered by «black rat». @param {Page} page */
const filterBlackRat = page => page.input($('grid-filter'), 'black rat');
/** «Ocultar el resto» ticked. */
const hideTheRest = () => {
  $('grid-hide').checked = true;
  $('grid-hide').dispatchEvent(new window.Event('change'));
};

test('a grid card shows the slot and its category, the name, the amp and the pedal, and the blocks that are on', async () => {
  const page = await openGrid();
  const p = decodeRecord(records[12]);
  const b = one(card(page, 12), 'button');
  assert.equal(one(b, 'span', '.num').textContent, `P012 · ${gainCategory(p)[0]}`);
  assert.equal(one(b, 'span', '.sub').textContent.length > 0, true);
  assert.match(String(b.dataset.tip), /^Bloques encendidos: /);
  assert.equal(one(card(page, 2), 'span', '.sub').textContent, 'sin ampli ni pedal');
  assert.equal(one(card(page, 2), 'button').dataset.tip, 'Bloques encendidos: ninguno');
  assert.equal(b.querySelectorAll('span')[1].textContent, p.name);
});

test('the list filter matches the name or the slot', async () => {
  const page = await openConnected();
  page.input($('filter'), 'p012');
  assert.deepEqual(page.listSlots('device-list'), [12]);
  page.input($('filter'), names(12).toUpperCase());
  assert.ok(page.listSlots('device-list').includes(12));
  page.input($('filter'), 'zzzz');
  assert.equal($('device-list').textContent, 'Sin coincidencias.');
  page.input($('filter'), '');
  assert.equal(page.listSlots('device-list').length, 200);
});

test('the grid filter also matches the models that are on, and dims the rest', async () => {
  const page = await openGrid();
  filterBlackRat(page);
  const dim = undimmed().map(li => Number(li.dataset.slot));
  assert.ok(dim.length > 0 && dim.length < 200);
  assert.equal(page.listSlots('preset-grid').length, 200);
  assert.equal(one($('grid-legend'), 'span', '.matches').textContent, `${dim.length} de 200 coinciden`);
  assert.equal($('grid-clear').hidden, false);
});

test('«Ocultar el resto» hides what does not match, and is remembered', async () => {
  const page = await openGrid();
  filterBlackRat(page);
  hideTheRest();
  const shown = page.listSlots('preset-grid').length;
  assert.ok(shown > 0 && shown < 200);
  assert.equal(page.stored('dnafx-grid').hide, true);
});

test('Quitar filtros clears the text and the filters of every mode', async () => {
  const page = await openGrid();
  filterBlackRat(page);
  hideTheRest();
  $('grid-clear').click();
  assert.equal($('grid-filter').value, '');
  assert.equal($('grid-clear').hidden, true);
  assert.equal(page.listSlots('preset-grid').length, 200);
});

test('«Ganancia» colours by estimated gain, with its legend in a fixed order', async () => {
  const page = await openGrid();
  await mode(page, 'Ganancia');
  const cats = legend().map(([n]) => n);
  const order = ['Limpio', 'Crunch', 'Distorsión', 'Alta ganancia', 'Acústico', 'Sin ampli'];
  assert.deepEqual(
    cats,
    order.filter(n => cats.includes(n)),
  );
  assert.equal(
    legend().reduce((s, [, n]) => s + n, 0),
    200,
  );
  assert.equal(card(page, 2).classList.contains('tinted'), true);
  assert.equal(card(page, 2).style.getPropertyValue('--cat'), 'var(--cat-grey)');
});

test('a legend category filters the grid, can be combined with others, and is undone with a second click', async () => {
  await openGrid();
  const clean = () => one($('grid-legend'), 'button', '[data-cat="Limpio"]');
  clean().focus();
  clean().click();
  assert.equal(clean().getAttribute('aria-pressed'), 'true');
  assert.equal(document.activeElement, clean()); // the legend is drawn again: the focus stays on it
  const n = Number(one(clean(), 'span', '.count').textContent);
  assert.equal(undimmed().length, n);
  assert.equal(one($('grid-modes'), 'button', '[data-mode=gain]').hasAttribute('data-filtered'), true);
  clean().click();
  assert.equal(clean().getAttribute('aria-pressed'), 'false');
});

test('«Origen» compares with the factory copy', async () => {
  const page = await openGrid();
  await mode(page, 'Origen');
  assert.deepEqual(legend(), [
    ['De fábrica', 199],
    ['Vacío', 1],
  ]);
});

test('a block mode colours by the model of that block, «apagado» last, with palette colours', async () => {
  const page = await openGrid();
  await mode(page, 'AMP');
  const cats = legend();
  assert.equal(cats.at(-1)?.[0] === 'apagado' || !cats.some(([n]) => n === 'apagado'), true);
  for (let i = 1; i < cats.length; i++) if (cats[i][0] !== 'apagado') assert.ok(cats[i - 1][1] >= cats[i][1]);
  const first = one($('grid-legend'), 'button');
  assert.equal(first.style.getPropertyValue('--cat'), 'var(--cat-blue)');
  assert.match(String(first.dataset.tip), /Pulsa para ver solo estos/);
});

test('a marked category still shows in the legend when no preset has it any more', async () => {
  const page = await openGrid();
  await mode(page, 'DS/OD');
  one($('grid-legend'), 'button').click();
  const marked = one($('grid-legend'), 'button', '[aria-pressed=true]').dataset.cat;
  page.input($('grid-filter'), 'P002');
  assert.ok(legend().some(([n]) => n === marked));
});

test('«Sin color» leaves the cards untinted and writes no category', async () => {
  const page = await openGrid();
  await mode(page, 'Sin color');
  assert.equal(card(page, 1).classList.contains('tinted'), false);
  assert.equal(one(card(page, 1), 'span', '.num').textContent, 'P001');
  assert.equal($('grid-legend').children.length, 0);
});

test('«Parecidos» scores every card against the selected preset and filters the most similar', async () => {
  const page = await openGrid();
  await mode(page, 'Parecidos');
  assert.equal(one(card(page, 1), 'span', '.num').textContent, 'P001 · Muy parecido · 100 %');
  const marked = all($('grid-legend'), 'button', '[aria-pressed=true]').map(b => b.dataset.cat);
  assert.deepEqual(marked, ['Muy parecido', 'Parecido']);
});

test('a star marks a favourite, kept in this browser by slot and name; «Favoritos» filters them', async () => {
  const page = await openGrid();
  star(page, 4).click();
  assert.equal(star(page, 4).textContent, '★');
  assert.equal(document.activeElement, star(page, 4));
  assert.deepEqual(page.stored('dnafx-favoritos'), { 4: names(4) });
  await mode(page, 'Favoritos');
  assert.deepEqual(legend(), [
    ['Favorito', 1],
    ['Resto', 199],
  ]);
  assert.equal(one($('grid-legend'), 'button', '[data-cat=Favorito]').getAttribute('aria-pressed'), 'true');
  star(page, 4).click();
  assert.deepEqual(page.stored('dnafx-favoritos'), {});
  $('grid-clear').click();
  await mode(page, 'Favoritos'); // with no favourite, choosing the mode filters nothing
  assert.equal($('grid-clear').hidden, true);
});

test('a renamed favourite stays a favourite', async () => {
  const page = await openGrid();
  star(page, 5).click();
  $('tab-editor').click();
  one(page.item('device-list', 5), 'button').click();
  await page.flush();
  page.input($('name'), 'Renombrado');
  $('btn-write').click();
  $('btn-write').click();
  await page.flush();
  assert.deepEqual(page.stored('dnafx-favoritos'), { 5: 'Renombrado' });
  $('tab-grid').click();
  assert.equal(star(page, 5).textContent, '★');
});
