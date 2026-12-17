// «Ritmos», the drum box: the grid of steps the user fills, which the computer plays. A fake AudioContext records
// what would sound, and when.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { openPage, all, fakeServer } from './page.js';
import { VOICES } from '../src/js/pattern.js';

/** How many audio sources those sounds take: a recording is one; the synthesized clap, three bursts. @param {...string} names */
const sources = (...names) => names.reduce((sum, name) => sum + (name === 'Palmada' ? 3 : 1), 0);

/** The recordings as the server would serve them. */
const recordings = () => Object.fromEntries(VOICES.map(v => [`dashboard/drums/${v.file}.wav`, 'RIFF']));

/** An AudioContext that makes no sound: it notes the time each source starts. Its clock is moved by the test. */
class FakeAudio {
  /** @type {FakeAudio[]} */
  static made = [];
  /** @type {number[]} */
  starts = [];
  currentTime = 0;
  sampleRate = 100;
  destination = {};
  static refuse = false;
  constructor() {
    FakeAudio.made.push(this);
  }
  async resume() {
    if (FakeAudio.refuse) throw new Error('sin audio');
  }
  node() {
    const param = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
    const node = {
      frequency: param,
      gain: param,
      Q: param,
      threshold: param,
      ratio: param,
      type: '',
      buffer: null,
      /** @param {unknown} next */
      connect: next => next,
      /** @param {number} t */
      start: t => this.starts.push(t),
      stop() {},
    };
    return node;
  }
  createOscillator = () => this.node();
  createGain = () => this.node();
  createBiquadFilter = () => this.node();
  createBufferSource = () => this.node();
  /** @type {string[]} the effects made, in order */
  effects = [];
  createWaveShaper = () => {
    this.effects.push('saturation');
    return this.node();
  };
  decodeAudioData = async () => ({});
  /** @param {number} _channels @param {number} length */
  createBuffer = (_channels, length) => {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  };
}

/** @param {Parameters<typeof openPage>[0]} [options] */
async function open(options) {
  const page = await openPage({ server: fakeServer({ files: recordings() }), ...options });
  FakeAudio.made = [];
  FakeAudio.refuse = false;
  Object.defineProperty(globalThis, 'AudioContext', { value: FakeAudio, configurable: true });
  const rows = () => all(page.$('seq-grid'), 'div', '.seq-row');
  /** @param {number} row */
  const steps = row => all(rows()[row], 'button');
  const on = () => all(page.$('seq-grid'), 'button', '[aria-pressed="true"]').map(b => b.getAttribute('aria-label'));
  const now = () => all(page.$('seq-grid'), 'button', '.now').map(b => b.getAttribute('aria-label'));
  return { ...page, rows, steps, on, now };
}

test('there is a row of 16 boxes for each sound, which work without the pedal', async () => {
  const { $, rows, steps } = await open();
  assert.deepEqual(
    rows().map(r => r.querySelector('span')?.textContent),
    ['Bombo', 'Caja', 'Charles', 'Charles abierto', 'Palmada', 'Timbal', 'Crash', 'Ride'],
  );
  assert.equal(steps(0).length, 16);
  assert.equal(
    [...steps(0), $('seq-play'), $('seq-clear'), $('seq-bpm')].some(c => c.disabled),
    false,
  );
});

test('a box is filled and emptied with a press, and the pattern and tempo are kept in the browser', async () => {
  const page = await open();
  const { $, steps, on, input, stored } = page;
  steps(0)[0].click();
  steps(1)[4].click();
  steps(1)[4].click();
  assert.deepEqual(on(), ['Bombo, paso 1']);
  input($('seq-bpm'), 90, 'change');
  assert.equal(stored('seq').bpm, 90);

  const again = await open({ storage: { seq: stored('seq') } });
  assert.deepEqual(again.on(), ['Bombo, paso 1']);
  assert.equal(again.$('seq-bpm').value, '90');
});

test('a tempo out of range or empty is brought back to one that works', async () => {
  const { $, input } = await open();
  for (const [typed, kept] of [
    [999, '260'],
    [1, '40'],
    ['', '120'],
  ]) {
    input($('seq-bpm'), 120, 'change');
    input($('seq-bpm'), typed, 'change');
    assert.equal($('seq-bpm').value, kept);
  }
});

test('playing sounds the filled boxes on their step, in a loop, and marks the step that sounds', async () => {
  const { $, steps, now, advance } = await open();
  steps(0)[0].click(); // kick on 1
  steps(2)[1].click(); // hi-hat on 2
  $('seq-play').click();
  assert.equal($('seq-play').textContent, '■ Parar');
  const [audio] = FakeAudio.made;
  /** Moves the clock of the sound to t seconds. @param {number} t */
  const to = async t => {
    audio.currentTime = t;
    await advance(25);
  };
  await to(0);
  await to(0.06);
  const kick = sources('Bombo');
  const both = kick + sources('Charles');
  assert.equal(audio.starts.length, kick);
  assert.equal(now().length, 8); // the column of step 1
  assert.equal(now()[0], 'Bombo, paso 1');
  await to(0.2);
  assert.equal(audio.starts.length, both);
  assert.ok(Math.abs(audio.starts[kick] - audio.starts[0] - 0.125) < 1e-9);
  assert.equal(now()[0], 'Bombo, paso 2');
  for (let t = 0.3; t < 2.2; t += 0.1) await to(t);
  assert.equal(audio.starts.length, 2 * both); // the bar came round again

  $('seq-play').click();
  assert.equal($('seq-play').textContent, '▶ Reproducir');
  assert.deepEqual(now(), []);
  await to(4);
  assert.equal(audio.starts.length, 2 * both);
  $('seq-play').click(); // the same audio output again
  assert.equal(FakeAudio.made.length, 1);
});

test('each recording the sounds name is in src/drums/', () => {
  const missing = VOICES.filter(v => v.file && !existsSync(new URL(`../src/drums/${v.file}.wav`, import.meta.url)));
  assert.deepEqual(missing, []);
});

test('a recording that cannot be loaded is logged and the rest still sound', async () => {
  const files = { ...recordings(), 'dashboard/drums/kick-01.wav': null };
  const { $, steps, advance, logLines } = await open({ server: fakeServer({ files }) });
  steps(0)[0].click();
  steps(1)[0].click();
  $('seq-play').click();
  await advance(25);
  assert.equal(FakeAudio.made[0].starts.length, 1);
  assert.ok(logLines().some(l => l.endsWith('! No se puede cargar el sonido de «Bombo»: HTTP 404')));
});

test('nothing is scheduled until the recordings are loaded, so that no beat is lost', async () => {
  const { $, steps, advance } = await open();
  /** @type {(() => void)[]} */
  const loads = [];
  class Slow extends FakeAudio {
    /** @override @returns {Promise<object>} */
    decodeAudioData = () => new Promise(resolve => loads.push(() => resolve({})));
  }
  Object.defineProperty(globalThis, 'AudioContext', { value: Slow, configurable: true });
  steps(0)[0].click();
  $('seq-play').click();
  await advance(25);
  assert.equal(FakeAudio.made[0].starts.length, 0);
  for (const load of loads) load();
  await advance(25);
  assert.equal(FakeAudio.made[0].starts.length, 1);
});

test('every sound can be played, and only the kick is saturated', async () => {
  const { $, steps, advance } = await open();
  for (let row = 0; row < 8; row++) steps(row)[0].click();
  $('seq-play').click();
  await advance(25);
  const [audio] = FakeAudio.made;
  assert.equal(audio.starts.length, sources(...VOICES.map(v => v.name)));
  assert.deepEqual(audio.effects, ['saturation']);
  assert.deepEqual(
    VOICES.filter(v => v.drive).map(v => v.name),
    ['Bombo'],
  );
});

test('«Estrofa» and «Estribillo» are two patterns: the one shown is filled, cleared and played', async () => {
  const { $, steps, on, advance, click } = await open();
  const [verse, chorus] = all($('seq-parts'), 'button');
  assert.deepEqual([verse.textContent, chorus.textContent], ['Estrofa', 'Estribillo']);
  steps(0)[0].click();
  await click(chorus);
  assert.equal(chorus.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(on(), []);
  steps(1)[0].click();
  steps(2)[0].click();
  $('seq-play').click();
  await advance(25);
  assert.equal(FakeAudio.made[0].starts.length, sources('Caja', 'Charles'));
  $('seq-clear').click();
  assert.deepEqual(on(), []);
  await click(verse);
  assert.deepEqual(on(), ['Bombo, paso 1']);
});

test('a style fills both parts and sets its tempo', async () => {
  const { $, on, click, stored } = await open();
  const [punk, , rock] = all($('seq-styles'), 'button');
  await click(punk);
  const verse = on();
  assert.ok(verse.length > 0);
  assert.equal($('seq-bpm').value, '180');
  await click(all($('seq-parts'), 'button')[1]);
  assert.notDeepEqual(on(), verse);
  await click(rock);
  assert.equal(stored('seq').bpm, 110);
});

test('the style chosen stays selected, until anything it set is changed', async () => {
  const page = await open();
  const { $, steps, input, click, stored } = page;
  const pressed = () => all($('seq-styles'), 'button', '[aria-pressed="true"]').map(b => b.textContent);
  assert.deepEqual(pressed(), []);
  const [punk, punk2] = all($('seq-styles'), 'button');
  await click(punk2);
  assert.deepEqual(pressed(), ['Punk 2']);
  const saved = stored('seq');
  await click(punk);
  assert.deepEqual(pressed(), ['Punk']);
  steps(5)[0].click(); // a box of the verse
  assert.deepEqual(pressed(), []);
  await click(punk);
  input($('seq-bpm'), 150, 'change');
  assert.deepEqual(pressed(), []);
  await click(punk);
  await click(all($('seq-parts'), 'button')[1]); // looking at the chorus changes nothing
  assert.deepEqual(pressed(), ['Punk']);
  steps(5)[0].click(); // a box of the chorus
  assert.deepEqual(pressed(), []);

  const again = await open({ storage: { seq: saved } }); // the page opened again
  assert.deepEqual(
    all(again.$('seq-styles'), 'button', '[aria-pressed="true"]').map(b => b.textContent),
    ['Punk 2'],
  );
});

/** The blocks of the song, as «name×bars». @param {Awaited<ReturnType<typeof open>>} page */
const song = page =>
  all(page.$('seq-song'), 'li').map(
    li => `${li.querySelector('span')?.textContent}×${li.querySelector('input')?.value}`,
  );

test('the song starts as 4 bars of verse and 4 of chorus; blocks are added, resized and removed', async () => {
  const page = await open();
  const { $, input, click, stored } = page;
  assert.deepEqual(song(page), ['Estrofa×4', 'Estribillo×4']);
  await click($('seq-add-chorus'));
  await click($('seq-add-verse'));
  input(all($('seq-song'), 'input')[0], 2, 'change');
  input(all($('seq-song'), 'input')[1], 99, 'change');
  input(all($('seq-song'), 'input')[2], '', 'change');
  assert.deepEqual(song(page), ['Estrofa×2', 'Estribillo×16', 'Estribillo×4', 'Estrofa×4']);
  await click(all($('seq-song'), 'button')[1]);
  assert.deepEqual(song(page), ['Estrofa×2', 'Estribillo×4', 'Estrofa×4']);
  assert.equal(stored('seq').song.length, 3);
});

test('a block is dragged to another place, or moved with Alt and the arrows', async () => {
  const page = await open();
  const { $, window, key } = page;
  const blocks = () => all($('seq-song'), 'li');
  /** @param {Element} node @param {string} type */
  const fire = (node, type) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    node.dispatchEvent(event);
    return event;
  };
  assert.equal(fire(blocks()[0], 'dragover').defaultPrevented, false); // nothing is being dragged
  fire(blocks()[1], 'dragstart');
  assert.equal(fire(blocks()[0], 'dragover').defaultPrevented, true);
  fire(blocks()[0], 'drop');
  assert.deepEqual(song(page), ['Estribillo×4', 'Estrofa×4']);
  fire(blocks()[1], 'drop'); // a drop of something else
  assert.deepEqual(song(page), ['Estribillo×4', 'Estrofa×4']);
  key(blocks()[0], 'ArrowDown', { altKey: true });
  assert.deepEqual(song(page), ['Estrofa×4', 'Estribillo×4']);
  key(blocks()[1], 'ArrowUp', { altKey: true });
  assert.deepEqual(song(page), ['Estribillo×4', 'Estrofa×4']);
  key(blocks()[0], 'ArrowUp', { altKey: true }); // already the first
  key(blocks()[0], 'ArrowDown'); // without Alt
  key(blocks()[0], 'a', { altKey: true });
  assert.deepEqual(song(page), ['Estribillo×4', 'Estrofa×4']);
});

test('«Encadenar» plays the blocks one after another, showing the part that sounds', async () => {
  const page = await open();
  const { $, steps, input, click, advance } = page;
  steps(0)[0].click(); // verse: one sound a bar
  await click(all($('seq-parts'), 'button')[1]);
  steps(1)[0].click();
  steps(2)[0].click(); // chorus: two
  input(all($('seq-song'), 'input')[0], 2, 'change');
  input(all($('seq-song'), 'input')[1], 1, 'change');
  await click($('seq-chain'));
  assert.equal($('seq-chain').getAttribute('aria-pressed'), 'true');
  $('seq-play').click();
  const [audio] = FakeAudio.made;
  /** Plays bar n (2 s each): what sounded in it, the part shown and the block marked. @param {number} n */
  const bar = async n => {
    const before = audio.starts.length;
    for (let t = n * 2 + 0.06; t < n * 2 + 1.9; t += 0.1) {
      audio.currentTime = t;
      await advance(25);
    }
    const shown = all($('seq-parts'), 'button', '[aria-pressed="true"]')[0].textContent;
    const marked = all($('seq-song'), 'li').findIndex(li => li.classList.contains('now'));
    return [audio.starts.length - before, shown, marked];
  };
  const verse = [sources('Bombo'), 'Estrofa', 0];
  assert.deepEqual(await bar(0), verse);
  assert.deepEqual(await bar(1), verse);
  assert.deepEqual(await bar(2), [sources('Caja', 'Charles'), 'Estribillo', 1]);
  assert.deepEqual(await bar(3), verse);
  $('seq-play').click();
  assert.equal($('seq-song').querySelectorAll('.now').length, 0);
});

test('with an empty song, «Encadenar» plays the part shown', async () => {
  const { $, steps, click, advance } = await open();
  for (let i = 0; i < 2; i++) await click(all($('seq-song'), 'button')[0]);
  await click($('seq-chain'));
  steps(0)[0].click();
  $('seq-play').click();
  await advance(25);
  assert.equal(FakeAudio.made[0].starts.length, sources('Bombo'));
});

test('a pattern saved before there were cymbals keeps its boxes', async () => {
  const old = Array.from({ length: 6 }, (_, v) => Array.from({ length: 16 }, (_, s) => v === 0 && s === 0));
  const { on, rows } = await open({ storage: { seq: { pattern: old, bpm: 100 } } });
  assert.deepEqual(on(), ['Bombo, paso 1']);
  assert.equal(rows().length, 8);
});

test('an audio output that cannot start is logged and the box stops', async () => {
  const { $, flush, logLines } = await open();
  FakeAudio.refuse = true;
  $('seq-play').click();
  await flush();
  assert.equal($('seq-play').textContent, '▶ Reproducir');
  assert.ok(logLines().at(-1)?.endsWith('! No se puede reproducir la caja de ritmos: sin audio'));
});
