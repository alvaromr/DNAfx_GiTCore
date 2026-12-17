// The test riff: the owner's data/riff.wav when serve.js has it, and otherwise an audio file the user picks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, fakeServer, all } from './page.js';
/** @import { DomOptions } from './page.js' */

/** The page, with the owner's riff on the server or (by default) without it, as in a clone. @param {DomOptions} [options] */
const open = async options => {
  const page = await openPage(options);
  /** @type {string[]} what each play() played */
  const played = [];
  const { play } = page.window.Audio.prototype;
  /** @this {HTMLAudioElement} */
  page.window.Audio.prototype.play = function () {
    played.push(this.src);
    return play.call(this);
  };
  return { ...page, played, buttons: all(document, 'button', '.riff-toggle') };
};
const withRiff = () => open({ server: fakeServer({ files: { 'riff.wav': 'RIFF' } }) });
/** Whether the click opens the file picker of the riff. @param {Awaited<ReturnType<typeof open>>} page @param {HTMLElement} button */
const opensPicker = async (page, button) => {
  let opened = false;
  const mark = () => {
    opened = true;
  };
  page.$('riff-file').addEventListener('click', mark);
  await page.click(button);
  page.$('riff-file').removeEventListener('click', mark);
  return opened;
};
/** The user picks that file in the picker of the riff (none: cancelled). @param {Awaited<ReturnType<typeof open>>} page @param {File[]} files */
const pick = async (page, files) => {
  const input = page.$('riff-file');
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new window.Event('change'));
  await page.flush();
};
/** console.error, caught: what the page logs, as [message, cause]. @param {import('node:test').TestContext} t */
const errorsOf = t => {
  const error = t.mock.method(console, 'error', () => {});
  return () => error.mock.calls.map(c => c.arguments.map(String));
};

test('the owner’s riff plays in a loop with either button, and the other one says it is playing', async () => {
  const page = await withRiff();
  const [a, b] = page.buttons;
  assert.match(String(a.dataset.tip), /^Reproduce en bucle un riff de guitarra sin efectos \(data\/riff\.wav/);
  assert.equal(await opensPicker(page, a), false);
  assert.deepEqual(page.played, ['http://localhost:8765/riff.wav']);
  assert.deepEqual([a.textContent, b.textContent], ['■ Parar riff', '■ Parar riff']);
  await page.click(b);
  assert.deepEqual([a.textContent, b.textContent], ['▶ Riff de prueba', '▶ Riff de prueba']);
});

test('without data/riff.wav, the button says so and picks an audio file of the user’s, which then plays in a loop', async t => {
  const errors = errorsOf(t);
  const page = await open();
  const [a, b] = page.buttons;
  assert.match(String(b.dataset.tip), /^No hay riff de prueba \(data\/riff\.wav\): elige un audio tuyo/);
  assert.equal(await opensPicker(page, b), true);
  assert.deepEqual(page.played, []);
  await pick(page, []); // cancelled: nothing plays
  assert.equal(a.textContent, '▶ Riff de prueba');
  await pick(page, [new File(['RIFF'], 'toma.wav')]);
  assert.match(page.played[0], /^blob:/);
  assert.deepEqual([a.textContent, b.textContent], ['■ Parar riff', '■ Parar riff']);
  await page.click(a);
  assert.equal(b.textContent, '▶ Riff de prueba');
  assert.equal(await opensPicker(page, a), false); // the same file again
  assert.equal(page.played.length, 2);
  assert.deepEqual(errors(), []); // a clone without data/ is no error
});

test('a picked file that cannot play says why, and the next click picks another one', async () => {
  const page = await open();
  page.window.Audio.prototype.play = async () => {
    throw new Error('The element has no supported sources.');
  };
  await pick(page, [new File(['hola'], 'notas.txt')]);
  assert.equal(page.notice(), 'No se puede reproducir el audio: The element has no supported sources.');
  assert.equal(page.isWarn(), true);
  assert.equal(await opensPicker(page, page.buttons[0]), true);
});

test('when the owner’s riff cannot play, it says why and keeps it', async () => {
  const page = await withRiff();
  page.window.Audio.prototype.play = async () => {
    throw new Error('play() failed');
  };
  await page.click(page.buttons[0]);
  assert.equal(page.notice(), 'No se puede reproducir el audio: play() failed');
  assert.equal(await opensPicker(page, page.buttons[0]), false);
});

test('a server that fails to say whether it has the riff is logged, and the button picks a file', async t => {
  for (const [server, cause] of /** @type {const} */ ([
    [fakeServer({ files: { 'riff.wav': 500 } }), 'Error: ../riff.wav: HTTP 500'],
    [fakeServer({ up: false }), 'TypeError: Failed to fetch'],
  ])) {
    const errors = errorsOf(t);
    const page = await open({ server });
    assert.deepEqual(
      errors().filter(([message]) => message.includes('riff')),
      [['Could not check the test riff:', cause]],
    );
    assert.equal(await opensPicker(page, page.buttons[0]), true);
    t.mock.restoreAll();
  }
});
