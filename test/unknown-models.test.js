// Models and settings the HB80 does not have: a .phb with them is not loaded; a preset with them (a record of
// another pedal) is shown in «Mandos» and «Comparar» as what it is. Without the pedal, so the desk has no slot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, one, all } from './page.js';
import { phbToPreset, encodeRecord } from '../src/js/codec.js';

const MODS = ['FX/COMP', 'DS/OD', 'AMP', 'CAB', 'NS GATE', 'EQ', 'MOD', 'DELAY', 'REVERB'];
const phb = {
  fileInfo: { device: 'HB80', preset_name: 'Raro' },
  effectModule: Object.fromEntries(MODS.map(m => [m, { TYPE: 0, SWITCH: 0, Data: {} }])),
};
phb.effectModule.AMP = { TYPE: 0, SWITCH: 1, Data: {} };
phb.effectModule.MOD = { TYPE: 0, SWITCH: 1, Data: {} };
const raro = () => {
  const { preset } = phbToPreset(phb);
  preset.modules[2].type = 70;
  Object.assign(preset.exp, { MODULE_CTRL: 20, PARA_CTRL: 99, FUN_SWITCH: 1 });
  return preset;
};
/** The page with «raro» (an amp model and an expression pedal target that do not exist) on the desk. */
const openWithRaro = async () => {
  const page = await openPage();
  const { loadPreset } = await page.module('editor.js');
  loadPreset(raro(), 'raro');
  return page;
};
/** «Comparar» shown with A and B chosen. @param {Awaited<ReturnType<typeof openPage>>} page */
const compare = async (page, a = 'cur', b = 'p:1') => {
  page.$('tab-compare').click();
  await page.flush();
  page.input(page.$('cmp-a'), a, 'change');
  page.input(page.$('cmp-b'), b, 'change');
  await page.flush();
};

test('a .phb with a model the HB80 does not have is not loaded, and says why', async () => {
  const page = await openPage();
  const { $ } = page;
  const input = $('file');
  const bad = structuredClone(phb);
  bad.effectModule.AMP.TYPE = 70;
  Object.defineProperty(input, 'files', { value: [new File([JSON.stringify(bad)], 'raro.phb')], configurable: true });
  input.dispatchEvent(new window.Event('change'));
  await page.flush();
  assert.equal(page.notice(), 'raro.phb no se carga: AMP TYPE 70 no existe en la HB80.');
  assert.equal(page.isWarn(), true);
  assert.equal($('name').value, '');
});

test('a preset loaded with no slot on the desk only says it was loaded', async () => {
  const page = await openWithRaro();
  assert.equal(page.notice(), 'raro cargado.');
  assert.equal(page.$('display').textContent, 'P---');
});

test('a model that does not exist is listed as such, with its own help', async () => {
  const { $ } = await openWithRaro();
  const amp = $('chain').children[2];
  const select = one(amp, 'select', 'select.model');
  assert.equal(select.value, '70');
  assert.equal(select.selectedOptions[0].text, '70 (no existe)');
  assert.equal(
    one(amp, 'p', '.model-info').textContent,
    'Modelo que no existe en el Core (¿preset de otra pedalera?).',
  );
  assert.equal(amp.querySelectorAll('.faders .fader').length, 6); // the parameters of the first model
});

test('an expression pedal pointing at a block and a parameter that do not exist shows their numbers', async () => {
  const page = await openWithRaro();
  const { $ } = page;
  const params = all($('chain').children[9], 'select', '.choices select')[2];
  assert.equal(params.selectedOptions[0].text, '#99');
  await compare(page);
  const exp = $('cmp-cards').children[9];
  const texts = [...exp.querySelectorAll('.cmp-text.a')].map(t => t.textContent);
  assert.ok(texts.includes('A · 20'));
  assert.ok(texts.includes('A · 99'));
});

test('compared, an unknown model has no help, and a parameter only B has takes the help of B', async () => {
  const page = await openWithRaro();
  await compare(page);
  const amp = page.$('cmp-cards').children[2];
  assert.equal(one(amp, 'div', '.cmp-text.a').textContent, '70 (no existe)');
  assert.equal(one(amp, 'span', '.model-info .a').textContent, 'A: ');
  await compare(page, 'p:1', 'cur');
  assert.equal(one(page.$('cmp-cards').children[2], 'span', '.model-info .b').textContent, 'B: ');
});

test('a parameter only one of the two models has takes its help from that model', async () => {
  const page = await openWithRaro();
  const { state } = await page.module('state.js');
  const b = structuredClone(state.current);
  b.modules[6].type = 8; // PITCH SHIFT: PITCH, which PHASER has not
  state.presets[2] = Object.assign(b, { id: 2, raw: encodeRecord(b, 2) });
  await compare(page, 'cur', 'p:2');
  const pitch = all(page.$('cmp-cards').children[6], 'div', '.fader').find(
    f => one(f, 'label').textContent === 'PITCH',
  );
  assert.match(String(pitch?.dataset.tip), /tono|Tono|semitono|octava/);
});

test('with no card selected, an arrow in «Presets» starts from the first card', async () => {
  const page = await openWithRaro();
  page.$('tab-grid').click();
  page.key(document.body, 'ArrowRight');
  await page.flush();
  assert.equal(page.$('display').textContent, 'P001');
});

test('two presets with the same unknown model: no help text, and no difference counted for it', async () => {
  const page = await openWithRaro();
  await compare(page, 'cur', 'cur');
  assert.equal(one(page.$('cmp-cards').children[2], 'p', '.model-info').textContent, '');
  assert.equal(page.$('cmp-summary').textContent, 'Son iguales: no hay ninguna diferencia.');
});
