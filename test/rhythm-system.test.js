// «Ritmos» (the pedal's drum machine and metronome) and «Sistema de la pedalera» (its global SYSTEM settings).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { openPage, factoryRecords, one, all, REPO } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';
import { $ } from '../src/js/ui.js';

test('«Sistema de la pedalera» shows the drawing of the pedal, which the page ships', async () => {
  const page = await openPage();
  const picture = page.$('panel-system').querySelector('img');
  assert.equal(picture?.getAttribute('src'), 'pedal-panel.svg');
  assert.match(picture?.getAttribute('alt') ?? '', /DNAfx GiT Core/);
  assert.ok(existsSync(new URL('src/pedal-panel.svg', REPO)));
});

/** The page with the pedal plugged in (its drum machine stopped on PUNK at 120 BPM), not connected yet. */
const open = async () => {
  const pedal = new FakePedal({ records: factoryRecords(), rhythm: [0, 0, 16, 10, 120, 0] });
  const hid = new FakeHid({ pedal });
  return { ...(await openPage({ hid })), pedal, hid };
};
/** The page connected to the pedal, with the drum machine read. */
const openConnected = async () => {
  const page = await open();
  await page.connect();
  return page;
};
/** @typedef {Awaited<ReturnType<typeof open>>} Page */
/** The button of a rhythm or a metronome. @param {string} name */
const style = name => {
  const button = all($('rh-styles'), 'button').find(b => b.textContent === name);
  assert.ok(button, `no style is named ${name}`);
  return button;
};
/** The last drum machine state sent to the pedal. @param {Page} page */
const lastRhythm = page => page.pedal.sent(0x8d).at(-1) ?? [];
const rhythmControls = () => [
  ...all($('panel-rhythm'), 'button', '#rh-bar button, #rh-styles button'),
  ...all($('panel-rhythm'), 'input', '#rh-bar input'),
];
/** The section of the metronomes, the last one. */
const metronomes = () => one($('rh-styles'), 'section', ':scope > section:last-child');
/** A row of «Sistema de la pedalera». @param {number} i */
const systemRow = i => $('system').children[i];

test('without the pedal, the drum machine is disabled and says why', async () => {
  await open();
  assert.equal($('rh-notice').textContent, 'Conecta la pedalera para usar la batería.');
  assert.ok(rhythmControls().every(c => c.disabled));
  assert.equal($('rh-now').textContent, '—');
});

test('without the pedal, an input on a disabled control sends nothing', async () => {
  const page = await open();
  page.input($('rh-bpm'), 100);
  await page.advance(60);
  assert.deepEqual(page.pedal.sent(0x8d), []);
});

test('the 40 rhythms are grouped as in the firmware, and the 10 metronomes apart', async () => {
  await open();
  const sections = all($('rh-styles'), 'section').map(s => [one(s, 'h3').textContent, all(s, 'button').length]);
  assert.deepEqual(sections, [
    ['Básicos (corcheas y semicorcheas)', 10],
    ['Rock', 10],
    ['Funk y soul', 5],
    ['Jazz', 5],
    ['Blues y country', 5],
    ['Latinos', 5],
    ['Metrónomo', 10],
  ]);
});

test('connected, it asks the pedal for the drum machine and shows it', async () => {
  const page = await open();
  $('btn-connect').click();
  await page.flush();
  assert.equal($('rh-notice').textContent, 'Leyendo la batería…');
  assert.ok(rhythmControls().every(c => c.disabled));
  await page.advance(1500);
  assert.equal($('rh-notice').textContent, '');
  assert.equal($('rh-now').textContent, '■ PUNK · 120 BPM');
  assert.equal($('rh-play').textContent, '▶ Reproducir');
  assert.equal($('rh-bpm').value, '120');
  assert.equal($('rh-bpm-num').value, '120');
  assert.equal($('rh-vol-out').textContent, '10');
  assert.equal(style('PUNK').getAttribute('aria-pressed'), 'true');
  assert.equal(metronomes().hidden, true); // metronomes hidden in rhythm mode
});

test('Reproducir starts it; the whole state is sent 60 ms after the last change', async () => {
  const page = await openConnected();
  $('rh-play').click();
  assert.equal($('rh-play').textContent, '■ Parar');
  assert.equal($('rh-now').textContent, '♪ PUNK · 120 BPM');
  assert.equal(style('PUNK').classList.contains('playing'), true);
  await page.advance(60);
  assert.deepEqual(lastRhythm(page), [1, 0, 16, 10, 120, 0]);
  $('rh-play').click();
  $('rh-play').click(); // stop and start again: one send with the last state
  await page.advance(60);
  assert.deepEqual(page.pedal.sent(0x8d).slice(-2), [
    [1, 0, 16, 10, 120, 0],
    [1, 0, 16, 10, 120, 0],
  ]);
});

test('a style plays it; the one playing stops it', async () => {
  const page = await openConnected();
  style('METAL').click();
  await page.advance(60);
  assert.deepEqual(lastRhythm(page), [1, 0, 19, 10, 120, 0]);
  style('METAL').click();
  await page.advance(60);
  assert.deepEqual(lastRhythm(page), [0, 0, 19, 10, 120, 0]);
});

test('BPM and volume, from the sliders or typed, are kept within 40–260', async () => {
  const page = await openConnected();
  page.input($('rh-bpm'), 200);
  page.input($('rh-vol'), 15);
  await page.advance(60);
  assert.deepEqual(lastRhythm(page), [0, 0, 16, 15, 200, 0]);
  page.input($('rh-bpm-num'), 999, 'change');
  await page.advance(60);
  assert.deepEqual(lastRhythm(page), [0, 0, 16, 15, 4, 1]); // 260
  page.input($('rh-bpm-num'), '', 'change');
  await page.advance(60);
  assert.deepEqual(lastRhythm(page).slice(4), [4, 1]); // empty: the tempo it had
});

test('switching to the metronome goes back to the last metronome chosen, and back again', async () => {
  const page = await openConnected();
  const [rhythmMode, metroMode] = all($('rh-modes'), 'button');
  metroMode.click();
  await page.advance(60);
  assert.deepEqual(lastRhythm(page).slice(1, 3), [1, 0]);
  assert.equal(metronomes().hidden, false);
  style('METRO 3/4').click();
  rhythmMode.click();
  await page.advance(60);
  assert.deepEqual(lastRhythm(page).slice(1, 3), [0, 16]);
  metroMode.click();
  await page.advance(60);
  assert.deepEqual(lastRhythm(page).slice(1, 3), [1, 2]);
  const sends = page.pedal.sent(0x8d).length;
  metroMode.click(); // the mode it already has
  await page.advance(60);
  assert.equal(page.pedal.sent(0x8d).length, sends);
});

test('Tap sets the tempo from the last taps less than 2.5 s apart', async t => {
  const page = await openConnected();
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  for (const ms of [0, 500, 1000]) {
    now = 1000 + ms;
    $('rh-tap').click();
  }
  await page.advance(60);
  assert.deepEqual(lastRhythm(page).slice(4), [120, 0]);
  now += 3000; // a pause: it starts again
  $('rh-tap').click();
  await page.advance(60);
  assert.deepEqual(lastRhythm(page).slice(4), [120, 0]);
});

test('a rhythm changed on the pedal shows at once; an unknown style is named by its number', async () => {
  const page = await openConnected();
  page.pedal.report(0x0c, [1, 0, 45, 3, 90, 0]);
  await page.flush();
  assert.equal($('rh-now').textContent, '♪ estilo 45 · 90 BPM');
  assert.equal($('rh-now').classList.contains('playing'), true);
});

test('SYSTEM: four settings, with the last known values in italics', async () => {
  await openConnected();
  const rows = [...$('system').children];
  assert.deepEqual(
    rows.map(r => one(r, 'label').textContent),
    ['INPUT LEVEL', 'SCREEN', 'CAB SIM', 'OTG'],
  );
  assert.deepEqual(
    rows.map(r => r.classList.contains('stale')),
    [true, true, true, true],
  );
  assert.deepEqual(
    rows.map(r => r.querySelector('output')?.textContent ?? one(r, 'select').value),
    ['0,0 dB', '19', '1,1', '0,0 dB'],
  );
  assert.deepEqual(
    all(rows[2], 'option').map(o => o.text),
    ['— sin leer —', 'L ON · R ON', 'L THRU · R ON', 'L ON · R THRU', 'L THRU · R THRU'],
  );
});

test('a setting moved here is sent 60 ms after the last move, shown confirmed and remembered', async () => {
  const page = await openConnected();
  const { pedal } = page;
  const range = one(systemRow(0), 'input');
  page.input(range, 0);
  page.input(range, 21);
  assert.equal(one(systemRow(0), 'output').textContent, '+6,0 dB');
  assert.equal(systemRow(0).classList.contains('stale'), false);
  await page.advance(60);
  assert.deepEqual(pedal.sent(0xa4), [[21, 0]]);
  assert.deepEqual(page.stored('dnafx-system')[0], [21]);
  const cab = one(systemRow(2), 'select');
  page.input(cab, '0,1', 'change');
  await page.advance(60);
  assert.deepEqual(pedal.sent(0xa6), [[0, 0, 1, 0]]);
  page.input(cab, '', 'change'); // «— sin leer —» sends nothing
  await page.advance(60);
  assert.equal(pedal.sent(0xa6).length, 1);
});

test('a setting changed on the pedal is shown and logged', async () => {
  const page = await openConnected();
  const { pedal } = page;
  pedal.report(0x24 + 1, [7, 0]);
  await page.flush();
  assert.equal(one(systemRow(1), 'output').textContent, '7');
  assert.ok(page.logLines().at(-1)?.endsWith('i pedalera: SCREEN = 7'));
  pedal.report(0x24 + 3, [0, 0]);
  await page.flush();
  assert.equal(one(systemRow(3), 'output').textContent, '−∞ dB');
  pedal.report(0x24 + 0, [5, 0]);
  await page.flush();
  assert.equal(one(systemRow(0), 'output').textContent, '−2,0 dB'); // the minus sign, as in «−∞»
});

test('without the pedal, a setting moved here is only shown', async () => {
  const page = await openConnected();
  const { pedal } = page;
  page.hid.unplug();
  await page.flush();
  const sends = pedal.sent(0xa5).length;
  page.input(one(systemRow(1), 'input'), 3);
  await page.advance(60);
  assert.equal(pedal.sent(0xa5).length, sends);
  assert.equal(one(systemRow(1), 'output').textContent, '3');
});

test('a failed send is logged', async () => {
  const page = await openConnected();
  page.pedal.sendReport = async () => {
    throw new Error('USB caído');
  };
  page.input(one(systemRow(1), 'input'), 4);
  $('rh-play').click();
  await page.advance(60);
  const lines = page
    .logLines()
    .slice(-4)
    .map(l => l.slice(13, 15));
  assert.deepEqual(lines, ['→ ', '! ', '→ ', '! ']);
  assert.ok(page.logLines().at(-1)?.endsWith('! USB caído'));
});
