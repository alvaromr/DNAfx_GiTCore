// «Comparar»: two presets side by side, block by block, with their differences counted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, factoryRecords, fakeServer, repoPhbFiles, one, all } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';
import { decodeRecord } from '../src/js/codec.js';

const records = factoryRecords();
/** The page connected to the pedal (on P012), with «Comparar» shown. */
const openCompare = async () => {
  const page = await openPage({
    hid: new FakeHid({ pedal: new FakePedal({ records, current: 12 }) }),
    server: fakeServer({ files: { 'presets/Roto.phb': null } }),
  });
  await page.connect();
  page.$('tab-compare').click();
  await page.flush();
  return page;
};
/** @typedef {Awaited<ReturnType<typeof openCompare>>} Page */
/** A and B chosen. @param {Page} page @param {string} a @param {string} b */
const choose = async (page, a, b) => {
  page.input(page.$('cmp-a'), a, 'change');
  page.input(page.$('cmp-b'), b, 'change');
  await page.flush();
};

test('by default A is what is saved in the slot and B what you edit: equal, so no differences', async () => {
  const { $ } = await openCompare();
  assert.equal($('cmp-a').value, 'saved');
  assert.equal($('cmp-b').value, 'cur');
  const name = decodeRecord(records[12]).name.trim();
  assert.equal($('cmp-a').selectedOptions[0].text, `Guardado en P012: ${name}`);
  assert.equal($('cmp-b').selectedOptions[0].text, `Lo que editas en P012: ${name}`);
  assert.deepEqual(
    [...$('cmp-a').querySelectorAll('optgroup')].map(g => [g.label, g.children.length]),
    [
      ['Ahora', 2],
      ['Pedalera', 200],
      ['Repo (.phb)', repoPhbFiles().length],
    ],
  );
  assert.equal($('cmp-summary').textContent, 'Son iguales: no hay ninguna diferencia.');
  assert.equal($('cmp-cards').children.length, 10);
  assert.ok([...$('cmp-cards').children].every(c => c.classList.contains('cmp-same')));
});

test('two different presets: one value per side where they differ, with the difference on the tip', async () => {
  const page = await openCompare();
  const { $ } = page;
  await choose(page, 'p:1', 'f:EXP GAIN.phb');
  assert.match($('cmp-summary').textContent, /^\d+ diferencias en \d+ bloques\.$/);
  const amp = $('cmp-cards').children[2];
  assert.equal(amp.getAttribute('aria-label'), 'AMP');
  const differing = amp.querySelectorAll('.cmp-vals .a').length;
  assert.ok(differing > 0);
  const fader = all(amp, 'div', '.fader').find(f => f.querySelectorAll('input').length === 2);
  assert.ok(fader);
  assert.match(String(fader.dataset.tip), /\(B [+−]\d+\)$/);
  assert.equal(
    one(fader, 'input')
      .getAttribute('aria-label')
      ?.startsWith(`${one(fader, 'label').textContent} A: `),
    true,
  );
});

test('«Solo diferencias» unticked shows every block at full strength', async () => {
  const page = await openCompare();
  const { $ } = page;
  await choose(page, 'p:1', 'f:EXP GAIN.phb');
  $('cmp-only').checked = false;
  $('cmp-only').dispatchEvent(new window.Event('change'));
  await page.flush();
  assert.ok([...$('cmp-cards').children].every(c => !c.classList.contains('cmp-same')));
});

test('Intercambiar swaps A and B', async () => {
  const page = await openCompare();
  const { $ } = page;
  await choose(page, 'p:1', 'f:EXP GAIN.phb');
  $('cmp-swap').click();
  await page.flush();
  assert.equal($('cmp-a').value, 'f:EXP GAIN.phb');
  assert.equal($('cmp-b').value, 'p:1');
});

test('models whose parameters differ show «—» where a model has none', async () => {
  const page = await openCompare();
  const { $ } = page;
  const p = decodeRecord(records[1]);
  const { loadPreset } = await page.module('editor.js');
  p.modules[0].type = 6; // YELLOW COMP: ATTACK, THRES, RATIO, LEVEL
  p.modules[6].type = 0; // PHASER
  p.modules[7].on = 1;
  loadPreset(p, 'Prueba');
  const q = decodeRecord(records[1]);
  q.modules[0].type = 0; // CRY WAH: Q, POSITION, PEAK, LEVEL
  q.modules[6].type = 3; // FLANGER: RATE, DEPTH, TONE
  q.modules[7].on = 0;
  q.exp.VOL_MAX = 50;
  q.exp.FUN_SWITCH = 1;
  const { state } = await page.module('state.js');
  state.presets[1] = Object.assign(q, { id: 1, raw: records[1] });
  await choose(page, 'cur', 'p:1');
  const fx = $('cmp-cards').children[0];
  const values = [...fx.querySelectorAll('.cmp-vals')].map(v => v.textContent);
  assert.ok(values.some(v => v.includes('—')));
  assert.equal(one(fx, 'span', '.model-info .a').textContent.startsWith('A: '), true);
  const leds = all($('cmp-cards').children[7], 'span', 'header .led'); // DELAY: on in A, off in B
  assert.deepEqual(
    leds.map(l => [l.className, l.getAttribute('aria-label'), l.dataset.tip]),
    [
      ['led a', 'A encendido', 'A: bloque encendido.'],
      ['led b', 'B apagado', 'B: bloque apagado.'],
    ],
  );
  assert.equal(
    one($('cmp-cards').children[2], 'span', 'header .led').getAttribute('aria-label'),
    String(p.modules[2].on ? 'encendido' : 'apagado'),
  );
  const exp = $('cmp-cards').children[9];
  assert.equal(exp.getAttribute('aria-label'), 'Pedal de expresión');
  assert.ok([...exp.querySelectorAll('.cmp-text.a')].some(t => t.textContent === 'A · no'));
});

test('one difference in one block is said in the singular', async () => {
  const page = await openCompare();
  const { state } = await page.module('state.js');
  const q = structuredClone(state.presets[1]);
  q.modules[8].v[1] += 1; // REVERB LEVEL
  state.presets[2] = q;
  await choose(page, 'p:1', 'p:2');
  assert.equal(page.$('cmp-summary').textContent, '1 diferencia en 1 bloque.');
});

test('a repo .phb that cannot be loaded says so and logs why; with no preset at all, it asks to connect', async t => {
  const error = t.mock.method(console, 'error', () => {});
  const page = await openCompare();
  const { $ } = page;
  const { repoFiles } = await page.module('repo.js');
  const { state } = await page.module('state.js');
  const { renderCompare } = await page.module('compare.js');
  repoFiles.push('Roto.phb');
  await renderCompare(); // the option exists now
  page.input($('cmp-b'), 'f:Roto.phb', 'change');
  await page.flush();
  assert.equal($('cmp-summary').textContent, 'No se pudo cargar uno de los dos.');
  assert.equal($('cmp-cards').children.length, 0);
  assert.deepEqual(
    error.mock.calls.map(c => c.arguments.map(String)),
    [['Could not load Roto.phb:', 'Error: ../presets/Roto.phb: HTTP 404']],
  );
  state.presets = [];
  await renderCompare();
  assert.equal($('cmp-summary').textContent, 'Conecta la pedalera o elige presets del repo.');
});

test('a slow choice is overtaken by the next one', async () => {
  const page = await openCompare();
  const { $ } = page;
  page.input($('cmp-b'), 'f:PITCH.phb', 'change');
  page.input($('cmp-b'), 'p:3', 'change');
  await page.flush();
  assert.equal($('cmp-b').value, 'p:3');
  assert.equal($('cmp-cards').children.length, 10);
});

test('with the expression pedal hidden, it is not compared', async () => {
  const page = await openCompare();
  const { $ } = page;
  const toggle = all(document, 'input', '.exp-toggle')[1];
  toggle.checked = false;
  toggle.dispatchEvent(new window.Event('change'));
  await page.flush();
  assert.equal($('cmp-cards').children.length, 9);
  toggle.checked = true;
  toggle.dispatchEvent(new window.Event('change'));
  await page.flush();
  assert.equal($('cmp-cards').children.length, 10);
});

test('an edited preset without a slot has no «Guardado en» option', async () => {
  const page = await openCompare();
  const { $ } = page;
  const { state } = await page.module('state.js');
  const { renderCompare } = await page.module('compare.js');
  const { blankPreset } = await import('../src/js/codec.js');
  state.current = blankPreset();
  await renderCompare();
  assert.equal(one($('cmp-a'), 'optgroup').children.length, 1);
  assert.equal(one($('cmp-a'), 'option').text, 'Lo que editas: sin nombre');
});
