// «Mandos» with the pedal connected: choosing presets, live editing and the expression pedal block. Undo, saving,
// export and the keyboard shortcuts: editor-save.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { one, all } from './page.js';
import { decodeRecord } from '../src/js/codec.js';
import { $ } from '../src/js/ui.js';
import {
  records,
  openConnected,
  select,
  openOn12,
  card,
  faders,
  numberOf,
  rangeOf,
  gain,
  expSelects,
  lastSent,
} from './editor-page.js';

test('clicking a preset of the list loads it on the desk and changes the pedal to it', async () => {
  const page = await openConnected();
  await select(page, 12);
  assert.equal($('display').textContent, 'P012');
  assert.equal($('name').value, decodeRecord(records[12]).name);
  assert.deepEqual(page.pedal.sent(0x96).at(-1), [12]);
  assert.equal(one(page.item('device-list', 12), 'button').getAttribute('aria-current'), 'true');
});

test('every block shows its model, the help of the model and its parameters', async () => {
  await openOn12();
  const amp = card(2);
  assert.equal(amp.getAttribute('aria-label'), 'AMP');
  assert.equal(one(amp, 'h3').textContent, 'AMP');
  const model = decodeRecord(records[12]).modules[2].type;
  assert.equal(one(amp, 'select', 'select.model').value, String(model));
  assert.equal(one(amp, 'select', 'select.model').options.length, 65);
  assert.deepEqual(
    faders(2).map(f => one(f, 'label').textContent),
    ['GAIN', 'BASS', 'MID', 'TREBLE', 'PRES', 'MST'],
  );
  assert.equal(card(3).querySelectorAll('.choices select').length, 2); // CAB: TUBE and MIC
  assert.equal(amp.style.getPropertyValue('--n'), '6');
});

test('a fader moved with «En vivo» sounds on the pedal at once, grouped every 40 ms', async () => {
  const page = await openOn12();
  const range = rangeOf(2, 'GAIN');
  page.input(range, 70);
  page.input(range, 71);
  assert.equal(gain(), '71');
  const before = page.pedal.sent(0x84).length;
  await page.advance(40);
  const sends = page.pedal.sent(0x84).slice(before);
  assert.equal(sends.length, 1);
  assert.equal(sends[0][4], 71);
  assert.equal($('btn-write').disabled, false);
  assert.equal($('btn-revert').disabled, false);
});

test('a typed value is kept inside the range of the parameter', async () => {
  const page = await openOn12();
  const num = numberOf(2, 'GAIN');
  page.input(num, 250, 'change');
  assert.equal(num.value, '100');
  page.input(num, 12.6, 'change');
  assert.equal(num.value, '13');
});

test('a bipolar parameter shows its offset (EQ: −16…16)', async () => {
  await openOn12();
  const eq = faders(5)[0];
  assert.equal(eq.classList.contains('bipolar'), true);
  const shown = Number(one(eq, 'input', 'input[type=number]').value);
  const stored = decodeRecord(records[12]).modules[5].v[0];
  assert.equal(shown, stored - 16);
});

test('the LED switches a block on or off', async () => {
  const page = await openOn12();
  const led = one(card(6), 'button', '.led');
  const on = led.getAttribute('aria-pressed') === 'true';
  led.click();
  assert.equal(led.getAttribute('aria-pressed'), String(!on));
  assert.equal(card(6).classList.contains('off'), on);
  await page.advance(40);
  assert.equal(lastSent(page, 0x88)[0], on ? 0 : 1);
  led.click();
  assert.equal(led.getAttribute('aria-pressed'), String(on));
  await page.advance(40);
  assert.equal(lastSent(page, 0x88)[0], on ? 1 : 0);
});

test('a live send that fails is logged', async () => {
  const page = await openOn12();
  page.pedal.sendReport = async () => {
    throw new Error('USB caído');
  };
  one(card(6), 'button', '.led').click();
  await page.advance(40);
  assert.ok(page.logLines().at(-1)?.endsWith('! USB caído'));
});

test('another model changes the parameters shown and their help', async () => {
  const page = await openOn12();
  page.input(one(card(0), 'select', 'select.model'), 6, 'change'); // YELLOW COMP
  assert.deepEqual(
    faders(0).map(f => one(f, 'label').textContent),
    ['ATTACK', 'THRES', 'RATIO', 'LEVEL'],
  );
  assert.match(one(card(0), 'p', '.model-info').textContent, /compresor|Compresor|COMP|comp/);
  await page.advance(40);
  assert.equal(lastSent(page, 0x82)[2], 6);
});

test('a choice parameter is a select (CAB MIC)', async () => {
  const page = await openOn12();
  const mic = all(card(3), 'div', '.choice').find(c => one(c, 'label').textContent === 'MIC');
  assert.ok(mic);
  page.input(one(mic, 'select'), 4, 'change');
  await page.advance(40);
  assert.equal(lastSent(page, 0x85)[6], 4);
});

test('the expression pedal block edits the settings stored with the preset', async () => {
  const page = await openOn12();
  assert.equal(card(9).getAttribute('aria-label'), 'Pedal de expresión');
  assert.equal(expSelects().length, 4);
  page.input(expSelects()[1], 2, 'change'); // BLOQUE = AMP: the parameter goes to its first one, GAIN
  const again = expSelects();
  assert.equal(again[2].value, '13');
  assert.equal(again[2].selectedOptions[0].text, 'GAIN');
  page.input(again[2], 15, 'change');
  page.input(again[0], 1, 'change');
  page.input(again[3], 1, 'change');
  page.input(one(card(9), 'input', '.faders input[type=range]'), 30);
  page.input(again[1], 2, 'change'); // the same block: the parameter stays
  assert.equal(expSelects()[2].value, '15');
  await page.advance(400);
  assert.equal($('btn-undo').disabled, false);
});

test('a parameter of another block is kept as an extra option', async () => {
  const page = await openOn12();
  const p = decodeRecord(records[12]);
  p.exp.MODULE_CTRL = 0;
  p.exp.PARA_CTRL = 13; // AMP GAIN while the block is FX/COMP
  page.input($('name'), 'x');
  const { loadPreset } = await page.module('editor.js');
  loadPreset(p, 'Prueba');
  const params = expSelects()[2];
  assert.equal(params.value, '13');
  assert.equal(params.selectedOptions[0].text, 'GAIN');
});

test('«Pedal de expresión» hides the block in «Mandos» and remembers it', async () => {
  const page = await openOn12();
  const toggle = one(document, 'input', '.exp-toggle');
  toggle.checked = false;
  toggle.dispatchEvent(new window.Event('change'));
  assert.equal($('chain').children.length, 9);
  assert.equal(page.storage.getItem('dnafx-exp'), '0');
  assert.deepEqual(
    all(document, 'input', '.exp-toggle').map(c => c.checked),
    [false, false],
  );
  toggle.checked = true;
  toggle.dispatchEvent(new window.Event('change'));
  assert.equal($('chain').children.length, 10);
});

test('without «En vivo» the edits stay on the desk', async () => {
  const page = await openOn12();
  $('live').checked = false;
  const before = page.pedal.frames.length;
  page.input(rangeOf(2, 'GAIN'), 5);
  await page.advance(40);
  assert.equal(page.pedal.frames.length, before);
});
