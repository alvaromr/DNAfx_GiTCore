// Smoke test of the real server: scripts/serve.js started as a program, as pnpm serve starts it, but on a free port
// (the owner's own server may hold 8765). It answers on 127.0.0.1 and on no other address of this machine.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { PORT } from '../scripts/serve.js';

const server = spawn(process.execPath, [fileURLToPath(new URL('../scripts/serve.js', import.meta.url)), '0'], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
after(() => server.kill()); // also when a test fails
/** @type {number} */
const port = await new Promise((resolve, reject) => {
  server.stdout.once('data', out => {
    const url = String(out).match(/^Dashboard en http:\/\/localhost:(\d+)\/dashboard\/\n$/);
    // 8765 would be the owner's server, which this test must never reach
    if (url && Number(url[1]) !== PORT) resolve(Number(url[1]));
    else reject(new Error(`serve.js wrote: ${out}`));
  });
  server.once('exit', code => reject(new Error(`serve.js ended with ${code}`)));
});

/**
 * The status of a GET of the page through that address of this machine. It rejects with ETIMEDOUT when nothing
 * answers within a second: a VPN's address drops the connection instead of refusing it, while the server answers on
 * loopback within milliseconds.
 * @param {string} address @returns {Promise<number | undefined>}
 */
const statusThrough = address =>
  new Promise((resolve, reject) => {
    const options = { host: address, port, path: '/dashboard/', headers: { host: `localhost:${port}` }, timeout: 1000 };
    const req = request(options, res => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error(`no answer from ${address}`), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
    req.end();
  });

test('it prints its address and serves the page on 127.0.0.1', async () => {
  assert.equal(await statusThrough('127.0.0.1'), 200);
});

test('it answers on no other address of this machine: not the IPv6 loopback, not the network ones', async () => {
  const others = Object.values(networkInterfaces())
    .flat()
    .filter(a => a && !a.internal && a.family === 'IPv4')
    .map(a => a?.address);
  for (const address of ['::1', ...others]) {
    await assert.rejects(statusThrough(String(address)), { code: /^(ECONNREFUSED|ETIMEDOUT)$/ }, address);
  }
});
