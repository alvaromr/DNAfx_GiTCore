// The page opened without serve.js answering (or from a copy without the repo), with a known pedal that fails to
// open: no repo list, no factory copy and a visible reason. The server answering without the owner's presets, or
// without the factory copy, also says so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, fakeServer, factoryRecords } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';

/** console.error, caught: what the page logs, as [message, cause]. @param {import('node:test').TestContext} t */
const errorsOf = t => {
  const error = t.mock.method(console, 'error', () => {});
  return () => error.mock.calls.map(c => c.arguments.map(String)).sort();
};
const offline = [
  ['Could not check the test riff:', 'TypeError: Failed to fetch'],
  ['Could not load the factory copy:', 'TypeError: Failed to fetch'],
  ['Could not read the list of presets:', 'TypeError: Failed to fetch'],
];

/** @param {import('node:test').TestContext} t */
const open = t => {
  const errors = errorsOf(t);
  const pedal = new FakePedal({ records: factoryRecords() });
  pedal.open = async () => {
    throw new Error('busy');
  };
  const opening = openPage({ hid: new FakeHid({ pedal, granted: true }), server: fakeServer({ up: false }) });
  return opening.then(page => ({ ...page, errors }));
};

test('a known pedal that cannot be opened again says why', async t => {
  const page = await open(t);
  assert.equal(page.notice(), 'No se pudo reabrir la pedalera: busy');
  assert.equal(page.isWarn(), true);
});

test('without the server the repo lists say how to start it, and the cause is logged', async t => {
  const { $, errors } = await open(t);
  for (const id of /** @type {const} */ (['repo-list', 'grid-repo'])) {
    assert.equal($(id).textContent, 'Arranca el servidor con pnpm serve para verlos.');
  }
  assert.deepEqual(errors(), offline);
});

test('without the factory copy the lists are empty and the origin legend says so', async t => {
  const { $ } = await open(t);
  assert.equal($('status').textContent, 'Desconectada');
  assert.equal($('device-list').textContent, 'Conecta la pedalera.');
  $('tab-grid').click();
  assert.equal($('preset-grid').textContent, 'Conecta la pedalera.');
});

test('a server without the factory copy is logged with its status', async t => {
  const errors = errorsOf(t);
  const { $ } = await openPage({
    server: fakeServer({ files: { 'dashboard/factory/dnafx-backup-de-fabrica.json': null } }),
  });
  assert.equal($('device-list').textContent, 'Conecta la pedalera.');
  assert.deepEqual(errors(), [
    ['Could not load the factory copy:', 'Error: factory/dnafx-backup-de-fabrica.json: HTTP 404'],
  ]);
});

test('without data/presets/, or with no .phb in it, the repo lists say there are none', async t => {
  const errors = errorsOf(t);
  for (const listing of [null, '<html><body><ul></ul></body></html>']) {
    const { $ } = await openPage({ server: fakeServer({ files: { 'presets/': listing } }) });
    for (const id of /** @type {const} */ (['repo-list', 'grid-repo'])) {
      assert.equal($(id).textContent, 'No hay presets en data/presets/.');
    }
  }
  assert.deepEqual(errors(), []);
});

test('a server error on the listing is logged, and the repo lists say to start the server again', async t => {
  const errors = errorsOf(t);
  const { $ } = await openPage({ server: fakeServer({ files: { 'presets/': 500 } }) });
  assert.equal($('repo-list').textContent, 'Arranca el servidor con pnpm serve para verlos.');
  assert.deepEqual(errors(), [['Could not read the list of presets:', 'Error: ../presets/: HTTP 500']]);
});
