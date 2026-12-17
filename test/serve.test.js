// serve.js: what it serves and what it refuses, on servers of the test's own on a free port of this machine, over a
// copy of the repo's layout in a temporary folder (and once over the real repo).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handler, refusal, cleanPath } from '../scripts/serve.js';

const root = mkdtempSync(join(tmpdir(), 'dnafx-serve-'));
for (const dir of ['src/factory', 'scripts', 'test', 'data/presets', 'data/backups', '.git'])
  mkdirSync(join(root, dir), { recursive: true });
const files = {
  'src/index.html': '<title>x</title>',
  'src/notes.txt': 'n',
  'src/mixer-panel.png': 'PNG',
  'src/pedal-panel.svg': '<svg/>',
  'src/locked.js': 'x',
  'src/factory/dnafx-backup-de-fabrica.json': '{"presets":[]}',
  'scripts/serve.js': 's',
  'test/page.js': 't',
  'data/presets/B.phb': '{}',
  'data/presets/5 degrees.phb': '{"a":1}',
  'data/presets/readme.txt': 'r',
  'data/backups/mine.json': '{}',
  'data/riff.wav': 'RIFF',
  '.git/config': '[core]',
};
// a clone without the owner's data: the page and nothing else
const bare = mkdtempSync(join(tmpdir(), 'dnafx-serve-bare-'));
mkdirSync(join(bare, 'src'));
writeFileSync(join(bare, 'src/index.html'), '<title>x</title>');
for (const [f, text] of Object.entries(files)) writeFileSync(join(root, f), text);
chmodSync(join(root, 'src/locked.js'), 0);

/** @param {import('node:http').RequestListener} h */
const listen = async h => {
  const server = createServer(h);
  await new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  return server;
};
const servers = [await listen(handler(root)), await listen(handler()), await listen(handler(bare))];
after(() => {
  for (const s of servers) s.close();
  for (const dir of [root, bare]) rmSync(dir, { recursive: true, force: true });
});
/**
 * A GET of path on one of the servers, with that Host header (by default, localhost and the server's port).
 * @param {string} path
 * @param {{ host?: string, server?: import('node:http').Server }} [options]
 * @returns {Promise<{ status: number | undefined, headers: import('node:http').IncomingHttpHeaders, body: string }>}
 */
const get = (path, { host, server = servers[0] } = {}) =>
  new Promise((resolve, reject) => {
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address()); // listening on a port
    const req = request({ port, host: '127.0.0.1', path, headers: { host: host ?? `localhost:${port}` } }, res => {
      let body = '';
      res.on('data', c => {
        body += c;
      });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });

test('it serves the dashboard with its factory backup, the .phb presets and the test riff, without cache and with their type', async () => {
  for (const [path, type, body] of [
    ['/dashboard/', 'text/html; charset=utf-8', '<title>x</title>'],
    ['/dashboard/index.html?v=1', 'text/html; charset=utf-8', '<title>x</title>'],
    ['/riff.wav', 'audio/wav', 'RIFF'],
    ['/dashboard/mixer-panel.png', 'image/png', 'PNG'],
    ['/dashboard/pedal-panel.svg', 'image/svg+xml', '<svg/>'],
    ['/dashboard/notes.txt', 'application/octet-stream', 'n'],
    ['/dashboard/factory/dnafx-backup-de-fabrica.json', 'application/json', '{"presets":[]}'],
    ['/presets/5%20degrees.phb', 'application/json', '{"a":1}'],
  ]) {
    const res = await get(path);
    assert.deepEqual(
      [res.status, res.headers['content-type'], res.headers['cache-control'], res.body],
      [200, type, 'no-store', body],
      path,
    );
  }
});

test('the listing of presets/ links every file, as the dashboard reads it', async () => {
  const res = await get('/presets/');
  assert.equal(res.status, 200);
  assert.equal(
    res.body,
    '<!doctype html><html><body><ul><li><a href="5%20degrees.phb">5 degrees.phb</a></li><li><a href="B.phb">B.phb</a></li><li><a href="readme.txt">readme.txt</a></li></ul></body></html>',
  );
});

test('without data/, the listing of presets/ and the test riff are not found', async () => {
  assert.equal((await get('/presets/', { server: servers[2] })).status, 404);
  assert.equal((await get('/riff.wav', { server: servers[2] })).status, 404);
  assert.equal((await get('/dashboard/', { server: servers[2] })).status, 200);
});

test('/dashboard goes to /dashboard/', async () => {
  const res = await get('/dashboard');
  assert.deepEqual([res.status, res.headers.location], [301, '/dashboard/']);
});

test('anything else of the repo is not found, .git, the backups, the scripts and the tests included', async () => {
  for (const path of [
    '/',
    '/.git/config',
    '/src/index.html',
    '/scripts/serve.js',
    '/test/page.js',
    '/dashboard/../test/page.js',
    '/data/backups/mine.json',
    '/data/presets/B.phb',
    '/backups/mine.json',
    '/presets/../backups/mine.json',
    '/presets/readme.txt',
    '/presets/sub/x.phb',
    '/dashboard/../.git/config',
    '/dashboard/%2e%2e/.git/config',
    '/presets',
    '/dashboardx/',
    '/riff.wav/x',
    '/data/riff.wav',
    '/presets/riff.wav',
  ]) {
    assert.equal((await get(path)).status, 404, path);
  }
});

test('a missing file or a folder is not found; a file it cannot read is a server error', async () => {
  assert.equal((await get('/dashboard/missing.js')).status, 404);
  assert.equal((await get('/presets/C.phb')).status, 404);
  assert.equal((await get('/dashboard/riff.wav')).status, 404); // the riff is in data/ now, not in src/
  assert.equal((await get('/dashboard/index.html/x')).status, 404);
  const error = console.error;
  console.error = () => {};
  const locked = await get('/dashboard/locked.js');
  console.error = error;
  assert.equal(locked.status, process.getuid?.() === 0 ? 200 : 500);
});

test('a request for another host or port is forbidden, and a malformed path is a bad request', async () => {
  const { port } = /** @type {import('node:net').AddressInfo} */ (servers[0].address());
  assert.equal((await get('/dashboard/', { host: `evil.example:${port}` })).status, 403);
  assert.equal((await get('/dashboard/', { host: 'localhost:8765' })).status, port === 8765 ? 200 : 403);
  assert.equal((await get('/dashboard/', { host: `127.0.0.1:${port}` })).status, 200);
  assert.equal((await get('/dashboard/%zz')).status, 400);
});

test('over the real repo it serves the dashboard page', async () => {
  const res = await get('/dashboard/', { server: servers[1] });
  assert.match(res.body, /<title>DNAfx Dashboard<\/title>/);
});

test('refusal and cleanPath, case by case', () => {
  assert.equal(refusal(undefined, '/dashboard/', 8765), 403);
  assert.equal(refusal('localhost', '/dashboard/', 8765), 403);
  assert.equal(refusal('localhost:8765', '/dashboard/', 8765), null);
  assert.equal(refusal('localhost:8765', '/dashboard/', 9000), 403);
  assert.equal(refusal('127.0.0.1:9000', '/dashboard/', 9000), null);
  assert.equal(cleanPath('/presets/../dashboard/'), '/dashboard/');
  assert.equal(cleanPath('/'), '/');
  assert.equal(cleanPath('/a//b/'), '/a/b/');
});
