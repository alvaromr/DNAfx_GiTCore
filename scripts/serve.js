// Serves the dashboard at http://localhost:8765/dashboard/ without cache, so that the browser always loads the latest
// one. Usage: pnpm serve (or node scripts/serve.js from any folder); an argument changes the port (0 picks a free one,
// as the smoke test does). Node's standard library only.
// It serves only what the dashboard needs: the page in src/ (at /dashboard/, the factory backup included), the
// .phb presets of data/presets/ (at /presets/, with their listing) and the owner's test riff, data/riff.wav (at
// /riff.wav). A request whose Host is not this server is refused, so that a web page cannot read it through DNS
// rebinding.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
/** @import { AddressInfo } from 'node:net' */

export const PORT = 8765;
const ROOT = fileURLToPath(new URL('../', import.meta.url));
/** @type {Record<string, string>} */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.phb': 'application/json',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const NOT_FOUND = ['ENOENT', 'ENOTDIR', 'EISDIR'];

/** The path of a request, decoded and normalized ('..' resolved), or null if it cannot be decoded. @param {string} url */
export function cleanPath(url) {
  let path;
  try {
    path = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return null; // a malformed escape, such as %zz: the request is refused with 400
  }
  return posix.normalize(path); // it keeps a trailing slash
}

/**
 * The HTTP status that refuses a request for a clean path, or null to serve it. Only a Host of this server (localhost
 * or 127.0.0.1, on the port it listens on) is served.
 * @param {string | undefined} host @param {string} path @param {number} port
 */
export function refusal(host, path, port) {
  if (!host || ![`localhost:${port}`, `127.0.0.1:${port}`].includes(host)) return 403;
  if (['/presets/', '/riff.wav', '/dashboard'].includes(path) || path.startsWith('/dashboard/')) return null;
  if (/^\/presets\/[^/]+\.phb$/.test(path)) return null;
  return 404;
}

/** A directory listing with one link per file, as Python's http.server writes it. @param {string[]} names */
const listing = names =>
  `<!doctype html><html><body><ul>${names.map(n => `<li><a href="${encodeURIComponent(n)}">${n}</a></li>`).join('')}</ul></body></html>`;

/** The request handler, serving the files under root (the repo). @param {string} [root] */
export const handler =
  (root = ROOT) =>
  /** @param {import('node:http').IncomingMessage} req @param {import('node:http').ServerResponse} res */
  async (req, res) => {
    /** @param {number} status @param {string | Buffer} body */
    const send = (status, body, type = 'text/plain; charset=utf-8', headers = {}) => {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers });
      res.end(body);
    };
    const path = cleanPath(String(req.url)); // always set on a request a server receives
    if (path === null) return send(400, '400\n');
    const status = refusal(req.headers.host, path, /** @type {number} */ (req.socket.localPort)); // set while open
    if (status) return send(status, `${status}\n`);
    if (path === '/dashboard') return send(301, '', undefined, { Location: '/dashboard/' });
    // where it is in the repo: the page in src/, and the presets and the riff (all that refusal() lets through
    // besides) in data/
    const inRepo = path.startsWith('/dashboard/') ? `/src/${path.slice('/dashboard/'.length)}` : `/data${path}`;
    const file = posix.join(root, inRepo.endsWith('/') && path !== '/presets/' ? `${inRepo}index.html` : inRepo);
    try {
      if (path === '/presets/') return send(200, listing((await readdir(file)).sort()), TYPES['.html']);
      return send(200, await readFile(file), TYPES[posix.extname(file)] ?? 'application/octet-stream');
    } catch (err) {
      // readdir and readFile reject only with Node's system errors, which carry a code
      if (NOT_FOUND.includes(String(/** @type {NodeJS.ErrnoException} */ (err).code))) return send(404, '404\n');
      console.error(err);
      return send(500, '500\n');
    }
  };

// The entry point, left out of the coverage: the tests drive handler() on servers of their own, and the smoke test
// (test/serve-smoke.test.js) starts this file as a program, on loopback only, and says where once it listens
/* node:coverage ignore next 6 */
if (import.meta.url === pathToFileURL(String(process.argv[1])).href) {
  const server = createServer(handler());
  server.listen(process.argv[2] ? Number(process.argv[2]) : PORT, '127.0.0.1', () => {
    console.log(`Dashboard en http://localhost:${/** @type {AddressInfo} */ (server.address()).port}/dashboard/`);
  });
}
