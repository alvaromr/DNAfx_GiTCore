// Test harness: the dashboard page in a headless DOM (happy-dom), with a fake pedal behind navigator.hid, a fake
// serve.js behind fetch and a pinned clock. Each openPage() starts the app on its own copy of the modules of
// src/js, which hold the page's state, so every test opens its own page and no test depends on another.
// Nothing here touches a real USB device or the network.
import { mock } from 'node:test';
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { Window } from 'happy-dom';
import { parseBackup } from '../src/js/codec.js';
import { MODS } from '../src/js/catalog.js';
import { must, $ } from '../src/js/ui.js';
import { FakeHid } from './fake-pedal.js';
/** @import { PageId } from '../src/js/ui.js' */

export const REPO = new URL('../', import.meta.url);
/** The test data: three factory .phb in presets/ (the repo list of the page) and the empty record of the pedal. */
export const FIXTURES = new URL('./fixtures/', import.meta.url);
export const PAGE_URL = 'http://localhost:8765/dashboard/';
export const NOW = Date.parse('2026-10-01T10:00:00Z');
/** @param {string} path */
const readRepo = path => readFileSync(new URL(path, REPO), 'utf8');

// A copy of a module of src/js is its URL with ?page=N, and the modules it imports get the same N. c8 adds up
// the coverage of every copy as that one file.
const JS = new URL('../src/js/', import.meta.url).href;
let copies = 0;
registerHooks({
  resolve(specifier, context, next) {
    const resolved = next(specifier, context);
    const copy = context.parentURL?.match(/\?page=\d+$/)?.[0];
    return copy && resolved.url.startsWith(JS) ? { ...resolved, url: resolved.url + copy } : resolved;
  },
});
/**
 * The modules of src/js that the tests import from the page they open.
 * @typedef {{ 'app.js': typeof import('../src/js/app.js'), 'compare.js': typeof import('../src/js/compare.js'),
 *   'device.js': typeof import('../src/js/device.js'), 'editor.js': typeof import('../src/js/editor.js'),
 *   'repo.js': typeof import('../src/js/repo.js'), 'state.js': typeof import('../src/js/state.js'),
 *   'ui.js': typeof import('../src/js/ui.js') }} Modules
 */
/** The page's own copy of src/js: module(file) imports that file and the ones it imports, in that copy. */
const modulesOfNewPage = () => {
  const copy = ++copies;
  /** @template {keyof Modules} F @param {F} file @returns {Promise<Modules[F]>} */
  return file => import(`${JS}${file}?page=${copy}`);
};

/** The 200 factory records by slot (src/factory/dnafx-backup-de-fabrica.json, the copy the app loads). */
export const factoryRecords = () => parseBackup(JSON.parse(readRepo('src/factory/dnafx-backup-de-fabrica.json')));
/** The record of an empty slot, as the pedal stores it (the factory backup has none). */
export const emptyRecord = () =>
  Uint8Array.from(readFileSync(new URL('empty-record.txt', FIXTURES), 'utf8').trim().split(' '), b => parseInt(b, 16));
/** Offset of block i in the blocks of a record (they start at byte 15) or of STATE_RX (they start at byte 2). @param {number} i */
export const blockOffset = i => MODS.slice(0, i).reduce((o, [, n]) => o + 4 + 2 * n, 0);
/** The .phb that the fake server lists in presets/: the ones of the fixtures. */
export const repoPhbFiles = () =>
  readdirSync(new URL('presets/', FIXTURES))
    .filter(f => f.endsWith('.phb'))
    .sort();

/**
 * fetch() of serve.js: the page's files from src/ (at dashboard/), and presets/ (with its directory listing) from the
 * fixtures. files: paths with the text they serve instead, null for a missing one or the HTTP status of an error.
 * @param {{ up?: boolean, files?: Record<string, string | number | null> }} [options]
 */
export function fakeServer({ up = true, files = {} } = {}) {
  /** @type {string[]} */
  const requests = [];
  /** @param {string | URL} input */
  const fetch = async input => {
    const url = new URL(input, PAGE_URL);
    requests.push(url.pathname);
    if (!up) throw new TypeError('Failed to fetch');
    const path = decodeURIComponent(url.pathname).slice(1);
    if (path in files) {
      const served = files[path];
      if (typeof served === 'number') return new Response(`${served}\n`, { status: served });
      return new Response(served, { status: served == null ? 404 : 200 });
    }
    if (path === 'presets/') {
      const links = repoPhbFiles()
        .map(f => `<li><a href="${encodeURIComponent(f)}">${f}</a></li>`)
        .join('');
      return new Response(`<html><body><ul>${links}</ul></body></html>`);
    }
    try {
      if (path.startsWith('presets/')) return new Response(readFileSync(new URL(path, FIXTURES), 'utf8'));
      return new Response(readRepo(path.replace(/^dashboard\//, 'src/')));
    } catch {
      return new Response('Not found', { status: 404 });
    }
  };
  return { fetch, requests };
}

/** @param {string} name @param {unknown} value */
const setGlobal = (name, value) =>
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

/**
 * storage: what this browser has saved, by key. hid: navigator.hid (null = a browser without WebHID). secure: a
 * secure context. localStorage: a replacement for the browser's, such as one that throws.
 * @typedef {object} DomOptions
 * @property {Record<string, unknown>} [storage]
 * @property {FakeHid | null} [hid]
 * @property {ReturnType<typeof fakeServer>} [server]
 * @property {boolean} [secure]
 * @property {Pick<Storage, 'getItem' | 'setItem'> | null} [localStorage]
 */

/**
 * The window of the page: what the harness and the tests use of it.
 * @typedef {object} DomWindow
 * @property {Document} document
 * @property {Navigator} navigator
 * @property {Storage} localStorage
 * @property {typeof Event} Event
 * @property {typeof KeyboardEvent} KeyboardEvent
 * @property {typeof HTMLElement} HTMLElement
 * @property {typeof HTMLSelectElement} HTMLSelectElement
 * @property {typeof HTMLAnchorElement} HTMLAnchorElement
 * @property {typeof Audio} Audio
 * @property {typeof getComputedStyle} getComputedStyle
 * @property {typeof addEventListener} addEventListener
 * @property {typeof removeEventListener} removeEventListener
 * @property {typeof dispatchEvent} dispatchEvent
 */

/** @type {Window | undefined} */
let lastWindow;
/** A headless page with index.html, without starting the app: for the modules that need the DOM. @param {DomOptions} [options] */
export function openDom({
  storage = {},
  hid = new FakeHid(),
  server = fakeServer(),
  secure = true,
  localStorage = null,
} = {}) {
  process.env.TZ = 'Europe/Madrid';
  mock.timers.reset(); // the timers of the page before, if any, go with it
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: NOW });
  lastWindow?.happyDOM.close(); // and so does its window
  const happyWindow = new Window({ url: PAGE_URL, width: 1280, height: 800 });
  lastWindow = happyWindow;
  // happy-dom implements the DOM that the app sees through these globals: the tests use the standard DOM types
  const window = /** @type {DomWindow} */ (/** @type {unknown} */ (happyWindow));
  const { document } = window;
  document.write(readRepo('src/index.html').replace(/<script[^>]*><\/script>/, ''));
  // happy-dom lacks the Option constructor and compares select values without turning numbers into strings
  /** @param {string} [text] @param {unknown} [value] */
  const option = (text = '', value = undefined) => {
    const o = document.createElement('option');
    o.text = text;
    if (value !== undefined) o.value = String(value);
    return o;
  };
  const setValue = must(must(Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')).set);
  Object.defineProperty(window.HTMLSelectElement.prototype, 'value', {
    ...Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value'),
    /** @param {unknown} v */
    set(v) {
      setValue.call(this, String(v));
    },
  });
  for (const [k, v] of Object.entries(storage))
    window.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  /** @type {{ name: string, blob: Blob }[]} */
  const downloads = [];
  /** @type {Map<string, Blob>} */
  const blobs = new Map();
  Object.assign(URL, {
    /** @param {Blob} blob */
    createObjectURL: blob => {
      const url = `blob:${PAGE_URL}${blobs.size}`;
      blobs.set(url, blob);
      return url;
    },
    revokeObjectURL: () => {},
  });
  const anchorClick = window.HTMLAnchorElement.prototype.click;
  /** @this {HTMLAnchorElement} */
  window.HTMLAnchorElement.prototype.click = function () {
    // a download: recorded instead of followed
    if (!this.download) return anchorClick.call(this);
    const blob = blobs.get(this.href);
    if (!blob) throw new Error(`a download of ${this.href}, which is no blob the page made`);
    downloads.push({ name: this.download, blob });
  };
  const navigator = Object.create(window.navigator);
  if (hid) Object.defineProperty(navigator, 'hid', { value: hid });
  Object.entries({
    window,
    document,
    navigator,
    Option: class {
      /** @param {string} [text] @param {unknown} [value] */
      constructor(text, value) {
        // biome-ignore lint/correctness/noConstructorReturn: new Option() returns an <option>, as in the browser
        return option(text, value);
      }
    },
    fetch: server.fetch,
    localStorage: localStorage ?? window.localStorage,
    Audio: window.Audio,
    isSecureContext: secure,
    innerWidth: 1280,
    innerHeight: 800,
    getComputedStyle: (/** @type {Element} */ el) => window.getComputedStyle(el),
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
  }).forEach(([k, v]) => {
    setGlobal(k, v);
  });
  const module = modulesOfNewPage();
  return { window, document, hid, server, downloads, storage: window.localStorage, module, ...helpers(window) };
}

/** openDom() and the app started (app.js), as when the page loads; settled, with its timers still pending. @param {DomOptions} [options] */
export async function openPage(options = {}) {
  const page = openDom(options);
  await page.module('app.js');
  await page.flush();
  return page;
}

/**
 * The element under root that matches selector (by default, the tag itself), which has that tag: it fails if there
 * is none or it has another tag, as $() does with the elements of index.html.
 * @template {keyof HTMLElementTagNameMap} K
 * @param {ParentNode} root
 * @param {K} tag
 * @param {string} [selector]
 * @returns {HTMLElementTagNameMap[K]}
 */
export function one(root, tag, selector = tag) {
  const node = root.querySelector(selector);
  if (node?.localName !== tag) throw new Error(`no <${tag}> matches ${selector}`);
  return /** @type {HTMLElementTagNameMap[K]} */ (node); // its tag was just checked
}
/**
 * Every element under root that matches selector (by default, the tag itself), each of which has that tag.
 * @template {keyof HTMLElementTagNameMap} K
 * @param {ParentNode} root
 * @param {K} tag
 * @param {string} [selector]
 * @returns {HTMLElementTagNameMap[K][]}
 */
export function all(root, tag, selector = tag) {
  return [...root.querySelectorAll(selector)].map(node => {
    if (node.localName !== tag) throw new Error(`a <${node.localName}> matches ${selector}, not a <${tag}>`);
    return /** @type {HTMLElementTagNameMap[K]} */ (node); // its tag was just checked
  });
}

/** @param {DomWindow} window */
function helpers(window) {
  const { document } = window;
  /** The element with the focus. */
  const focused = () => {
    const node = document.activeElement;
    if (!(node instanceof window.HTMLElement)) throw new Error('the focus is on no element of the page');
    return node;
  };
  const flush = async () => {
    for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r));
  };
  /** @param {number} ms */
  const advance = async ms => {
    await flush();
    mock.timers.tick(ms);
    await flush();
  };
  /** @param {EventTarget} target @param {string} k @param {KeyboardEventInit} [init] */
  const key = (target, k, init = {}) => {
    const ev = new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(ev);
    return ev;
  };
  /** @param {HTMLInputElement | HTMLSelectElement} node @param {unknown} value */
  const input = (node, value, type = 'input') => {
    node.value = String(value);
    node.dispatchEvent(new window.Event(type, { bubbles: true }));
  };
  /** @param {HTMLElement} node */
  const click = async node => {
    node.click();
    await flush();
  };
  // «Conectar» with a pedal that answers: the read ends 1.5 s after the last record
  const connect = async () => {
    $('btn-connect').click();
    await advance(1500);
  };
  /** @param {Node} node */
  const text = node => node.textContent;
  const notices = () =>
    /** @type {[text: string, warn: boolean][]} */ (
      [...document.querySelectorAll('.notice-out')].map(p => [p.textContent, p.classList.contains('warn')])
    );
  const notice = () => notices()[0][0];
  const isWarn = () => notices()[0][1];
  const logLines = () => $('log').textContent.split('\n').filter(Boolean);
  /**
   * What the page saved in this browser under key, parsed: JSON.parse's any, so that each test reads the shape it
   * expects. It fails if nothing is saved there.
   * @param {string} key
   */
  const stored = key => {
    const text = window.localStorage.getItem(key);
    if (text === null) throw new Error(`nothing is saved under ${key}`);
    return JSON.parse(text);
  };
  /** The slots a list shows, in order. @param {PageId} id */
  const listSlots = id => all($(id), 'li', ':scope > li[data-slot]').map(li => Number(li.dataset.slot));
  /** The card or row of a slot in a list. @param {PageId} listId @param {number} slot */
  const item = (listId, slot) => one($(listId), 'li', `:scope > li[data-slot="${slot}"]`);
  return {
    $,
    focused,
    flush,
    advance,
    key,
    input,
    click,
    connect,
    text,
    notices,
    notice,
    isWarn,
    logLines,
    stored,
    listSlots,
    item,
  };
}
