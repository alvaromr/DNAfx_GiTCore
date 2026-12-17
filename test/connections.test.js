// «Mesa»: the two diagrams of the mixer, their buttons and the signal the user follows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { openPage, all, REPO } from './page.js';

/** The page with the tab shown. @param {Parameters<typeof openPage>[0]} [options] */
async function openTab(options) {
  const page = await openPage(options);
  await page.click(page.$('tab-connections'));
  const diagrams = () => [page.$('mixer-wiring'), page.$('mixer-boxes')];
  /** The button of a control in a diagram. @param {Element} diagram @param {string} id */
  const control = (diagram, id) => {
    const node = diagram.querySelector(`[data-control="${id}"]`);
    if (!node) throw new Error(`no control ${id}`);
    return node;
  };
  /** @param {Element} node */
  const press = node => node.dispatchEvent(new page.window.Event('click'));
  /** The sounds a box lists. @param {Element} diagram @param {string} id */
  const sounds = (diagram, id) => [...diagram.querySelectorAll(`[data-box="${id}"] text`)].map(t => t.textContent);
  return { ...page, diagrams, control, press, sounds };
}
const FOUR = ['micro 1', 'micro 2', 'guitarra', 'batería'];

test('the tab opens with the recording setup in both diagrams', async () => {
  const { $, diagrams, control, sounds } = await openTab();
  const [wiring, boxes] = diagrams();
  assert.equal($('panel-connections').hidden, false);
  assert.deepEqual(sounds(wiring, 'headphones'), [...FOUR, 'pista 1']);
  assert.deepEqual(sounds(wiring, 'recorded'), FOUR);
  assert.deepEqual(sounds(boxes, 'mix'), FOUR);
  assert.deepEqual(sounds(boxes, 'stream'), [...FOUR, 'pista 1']);
  for (const d of [wiring, boxes]) assert.match(control(d, 'streamIn').textContent, /PUENTEADO$/);
});

test('the computer is not named: its two sides are USB IN and USB OUT of the mixer', async () => {
  const { $, diagrams, control } = await openTab();
  for (const d of diagrams()) {
    assert.match(control(d, 'track').textContent, /USB IN/);
    assert.match(d.textContent, /USB OUT/);
  }
  const said = [$('panel-connections'), $('tab-connections')]
    .flatMap(node => [node, ...node.querySelectorAll('*')])
    .flatMap(node => [node.textContent, node.getAttribute('aria-label'), node.getAttribute('data-tip')]);
  assert.doesNotMatch(said.join('\n'), /\bmac\b|audacity/i);
});

test('the tab is «Mesa» and, inside, it is titled with the model of the mixer', async () => {
  const { $ } = await openTab();
  assert.equal($('tab-connections').textContent, 'Mesa');
  assert.equal($('panel-connections').querySelector('h1')?.textContent, 'Behringer Xenyx 802S');
});

test('its names carry no emojis nor record dots', async () => {
  const { $ } = await openTab();
  assert.doesNotMatch($('panel-connections').textContent, /[\p{Extended_Pictographic}⏺●]/u);
});

test('the feedback warning and the way back to the recording setup are below the inside diagram', async () => {
  const { $ } = await openTab();
  const card = $('mixer-boxes').parentElement;
  const order = [...(card?.querySelectorAll('[id]') ?? [])].map(node => node.id);
  assert.deepEqual(order.slice(order.indexOf('mixer-boxes') + 1), ['mixer-warning', 'mixer-reset']);
});

test('inside the mixer each signal reaches its button and stops there while the button blocks it', async () => {
  const { diagrams, control, press } = await openTab();
  const [, boxes] = diagrams();
  /** The sounds drawn along a stretch of cable. @param {string} stretch */
  const along = stretch =>
    [...boxes.querySelectorAll(`[data-along="${stretch}"]`)].map(p => p.getAttribute('class')?.split('sig-')[1]);
  const all5 = ['mic1', 'mic2', 'guitar', 'drums', 'track'];
  // both ways back from STREAM are closed: the signal gets to the button and no further
  assert.deepEqual([along('toMixUp'), along('toMixIn')], [['track'], []]);
  assert.deepEqual([along('level78Up'), along('level78In')], [['track'], []]);
  // STREAM TO MONITOR: both sides reach the lever
  assert.deepEqual([along('fromMix'), along('fromStream')], [all5.slice(0, 4), all5]);
  assert.deepEqual([along('mic1-gain'), along('mic1-level'), along('mic1-mix')], [['mic1'], ['mic1'], ['mic1']]);
  press(control(boxes, 'gain1'));
  assert.deepEqual([along('mic1-gain'), along('mic1-level'), along('mic1-mix')], [['mic1'], [], []]);
  press(control(boxes, 'gain1'));
  press(control(boxes, 'level1'));
  assert.deepEqual([along('mic1-level'), along('mic1-mix')], [['mic1'], []]);
  press(control(boxes, 'level34'));
  assert.deepEqual([along('guitar-level'), along('guitar-mix')], [['guitar'], []]);
  press(control(boxes, 'toMix'));
  assert.deepEqual(along('toMixIn'), ['track']);
});

test('a press in one diagram changes both, with the mouse and with the keyboard', async () => {
  const { diagrams, control, press, sounds, key } = await openTab();
  const [wiring, boxes] = diagrams();
  press(control(boxes, 'mic1'));
  assert.equal(control(wiring, 'mic1').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(sounds(wiring, 'recorded'), FOUR.slice(1));
  assert.equal(key(control(wiring, 'mic1'), 'Enter').defaultPrevented, true);
  assert.equal(control(boxes, 'mic1').getAttribute('aria-pressed'), 'true');
  key(control(wiring, 'mic2'), ' ');
  key(control(wiring, 'mic2'), 'a'); // any other key does nothing
  assert.deepEqual(sounds(boxes, 'mix'), ['micro 1', 'guitarra', 'batería']);
});

test('STREAM IN goes off and playing, and the empty boxes say so', async () => {
  const { diagrams, control, press, sounds } = await openTab();
  const [wiring, boxes] = diagrams();
  press(control(boxes, 'streamIn'));
  assert.match(control(wiring, 'streamIn').textContent, /apagado$/);
  assert.equal(control(wiring, 'streamIn').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(sounds(wiring, 'headphones'), ['pista 1']);
  press(control(boxes, 'streamIn'));
  assert.match(control(wiring, 'streamIn').textContent, /SUENA$/);
  press(control(boxes, 'phones'));
  assert.deepEqual(sounds(wiring, 'headphones'), ['nada']);
});

test('the bridge cable is drawn only while it is on, and with STREAM TO MIX it warns of feedback', async () => {
  const { $, diagrams, control, press } = await openTab();
  const [, boxes] = diagrams();
  const bridge = () => boxes.querySelector('[data-cable="bridge"]')?.getAttribute('display');
  assert.equal(bridge(), 'inline');
  assert.equal($('mixer-warning').hidden, true);
  press(control(boxes, 'toMix'));
  assert.equal($('mixer-warning').hidden, false);
  press(control(boxes, 'streamIn'));
  assert.equal(bridge(), 'none');
  assert.equal($('mixer-warning').hidden, true);
});

test('LEVEL 7/8 up draws the track going into the mix', async () => {
  const { diagrams, control, press, sounds } = await openTab();
  const [, boxes] = diagrams();
  const trackCables = () => boxes.querySelectorAll('.mixer-flow.sig-track').length;
  const before = trackCables();
  press(control(boxes, 'level78'));
  assert.deepEqual(sounds(boxes, 'mix'), [...FOUR, 'pista 1']);
  assert.ok(trackCables() > before);
});

test('«Volver a la configuración de grabación» undoes every change', async () => {
  const { $, diagrams, control, press, click, sounds } = await openTab();
  assert.equal($('mixer-reset').textContent, 'Volver a la configuración de grabación');
  const [wiring] = diagrams();
  for (const id of ['mic1', 'monitor', 'streamIn', 'main']) press(control(wiring, id));
  await click($('mixer-reset'));
  assert.deepEqual(sounds(wiring, 'headphones'), [...FOUR, 'pista 1']);
  assert.equal(control(wiring, 'main').getAttribute('aria-pressed'), 'true');
});

test('following a signal marks its sockets and knobs and says what they are, until pressed again', async () => {
  const { $, diagrams, click } = await openTab();
  const [wiring] = diagrams();
  const buttons = all($('mixer-signals'), 'button');
  assert.equal(buttons.length, 10);
  const marks = () => wiring.querySelectorAll('.mixer-mark').length;
  await click(buttons[0]);
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'true');
  assert.ok(marks() > 0);
  assert.equal($('mixer-detail').textContent, 'Entra por MIC 1. Mandos: GAIN, HIGH, MID, LOW, PAN, LEVEL.');
  await click(buttons[1]);
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'false');
  await click(buttons[1]);
  assert.equal(marks(), 0);
  assert.equal($('mixer-detail').textContent, 'Ninguna señal elegida.');
});

test('the drawing of the mixer panel, which the page ships, is behind the wiring', async () => {
  const { $ } = await openTab();
  assert.equal($('mixer-wiring').querySelector('image')?.getAttribute('href'), 'mixer-panel.png');
  assert.ok(existsSync(new URL('src/mixer-panel.png', REPO)));
});
