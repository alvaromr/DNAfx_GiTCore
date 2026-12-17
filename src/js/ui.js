// DOM helpers shared by the views: elements, notices, status, USB log, downloads, storage, tabs and tooltips.

// The elements of index.html that the code finds by id, with their tag: $() gives each one its type, and fails if the
// page does not have it (every use runs in the tests, so a wrong id or tag fails there)
const PAGE = /** @type {const} */ ({
  'btn-backup': 'button',
  'btn-connect': 'button',
  'btn-export': 'button',
  'btn-import': 'button',
  'btn-read': 'button',
  'btn-redo': 'button',
  'btn-restore': 'button',
  'btn-revert': 'button',
  'btn-undo': 'button',
  'btn-write': 'button',
  chain: 'div',
  'cmp-a': 'select',
  'cmp-b': 'select',
  'cmp-cards': 'div',
  'cmp-only': 'input',
  'cmp-summary': 'p',
  'cmp-swap': 'button',
  'device-list': 'ul',
  display: 'span',
  file: 'input',
  filter: 'input',
  'grid-clear': 'button',
  'grid-filter': 'input',
  'grid-hide': 'input',
  'grid-legend': 'div',
  'grid-modes': 'div',
  'grid-repo': 'ul',
  live: 'input',
  log: 'pre',
  name: 'input',
  'mixer-boxes': 'div',
  'mixer-detail': 'p',
  'mixer-reset': 'button',
  'mixer-signals': 'div',
  'mixer-warning': 'p',
  'mixer-wiring': 'div',
  'panel-compare': 'div',
  'panel-connections': 'div',
  'panel-editor': 'div',
  'panel-grid': 'div',
  'panel-log': 'div',
  'panel-rhythm': 'div',
  'panel-system': 'div',
  'preset-grid': 'ul',
  'repo-list': 'ul',
  'restore-file': 'input',
  'rh-bpm-num': 'input',
  'rh-bpm': 'input',
  'rh-modes': 'div',
  'rh-notice': 'p',
  'rh-now': 'output',
  'rh-play': 'button',
  'rh-styles': 'div',
  'rh-tap': 'button',
  'rh-vol-out': 'output',
  'rh-vol': 'input',
  'riff-file': 'input',
  'seq-add-chorus': 'button',
  'seq-add-verse': 'button',
  'seq-bpm': 'input',
  'seq-chain': 'button',
  'seq-song': 'ol',
  'seq-clear': 'button',
  'seq-grid': 'div',
  'seq-parts': 'div',
  'seq-play': 'button',
  'seq-styles': 'div',
  status: 'span',
  system: 'div',
  'tab-compare': 'button',
  'tab-connections': 'button',
  'tab-editor': 'button',
  'tab-grid': 'button',
});
/** @typedef {keyof typeof PAGE} PageId */

/**
 * @template {PageId} K
 * @param {K} id
 * @returns {HTMLElementTagNameMap[(typeof PAGE)[K]]}
 */
export function $(id) {
  const node = document.getElementById(id);
  if (node?.localName !== PAGE[id]) throw new Error(`index.html has no <${PAGE[id]} id="${id}">`);
  return /** @type {HTMLElementTagNameMap[(typeof PAGE)[K]]} */ (node); // its tag was just checked
}

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {string} [className]
 * @param {string | number} [text]
 */
export function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = String(text);
  return node;
}
/** @param {number | null | undefined} id */
export const slotLabel = id => (id == null ? 'P---' : `P${String(id).padStart(3, '0')}`);
/** @param {number} n @param {string} noun */
export const count = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`; // «1 preset», «2 presets»
/**
 * The value, which the code knows is there, such as an element it built itself; fails loudly if it is not.
 * @template T
 * @param {T | null | undefined} value
 * @returns {T}
 */
export function must(value) {
  if (value == null) throw new Error('a value the dashboard built itself is missing');
  return value;
}
/** The file chosen in a file input, which is emptied so that the same file can be chosen again. @param {HTMLInputElement} input */
export function takeFile(input) {
  const f = must(input.files)[0]; // a file input always has its list
  input.value = '';
  return f;
}
/** The message of a caught error: everything the dashboard catches is an Error (DOM, fetch, JSON or its own). */
export const errorMessage = (/** @type {unknown} */ err) => /** @type {Error} */ (err).message;
/** A file of serve.js; rejects when the server does not answer, and also when it answers with an error. @param {string} url */
export async function fetchOk(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

// localStorage can be missing or blocked (private mode, blocked site data) and a value can be damaged: these never
// throw. A value that cannot be read falls back to its default, and says so in the USB log; the first one that
// cannot be saved says so in the notice (the value lives until reload).
// A stored value is taken to have the shape of its fallback: only the dashboard writes these keys.
/** @template T @param {string} key @param {T} fallback @returns {T} */
export function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch (err) {
    log('!', `no se pudo leer ${key} de este navegador (${errorMessage(err)}): se usa el valor por defecto`);
    return fallback;
  }
}
let saveFailed = false;
/** @param {string} key @param {unknown} value */
export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    log('!', `no se pudo guardar ${key} en este navegador (${errorMessage(err)})`);
    if (saveFailed) return;
    saveFailed = true;
    notice('Este navegador no deja guardar datos: los favoritos y las preferencias se perderán al recargar.', true);
  }
}

/** @param {'→' | '←' | 'i' | '!'} dir sent, received, information or problem @param {string} text */
export function log(dir, text) {
  // «Tráfico USB» tab
  const pre = $('log');
  const lines = `${pre.textContent}${new Date().toISOString().slice(11, 23)} ${dir} ${text}\n`.split('\n');
  pre.textContent = lines.slice(-400).join('\n');
  $('panel-log').scrollTop = $('panel-log').scrollHeight;
}

/** @param {string} text */
export function notice(text, warn = false) {
  // the same notice in «Mandos» and «Presets»
  for (const p of document.querySelectorAll('.notice-out')) {
    p.textContent = text;
    p.classList.toggle('warn', warn);
  }
}

/** @param {string} text @param {'' | 'ok' | 'err'} kind */
export function setStatus(text, kind = '') {
  $('status').textContent = text;
  $('status').className = `pill ${kind}`;
}

/** @param {string} filename @param {string} text */
export function download(filename, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

// Writing to the device asks for a second click: the first one lists what each slot has now and what it will have
export const CONFIRM_MS = 15000;
/** @param {string} title @param {[slot: number, before: string | null | undefined, after: string, detail: string][]} rows */
export function confirmNotice(title, rows) {
  const lines = rows
    .slice(0, 12)
    .map(
      ([s, before, after, detail]) =>
        `${slotLabel(s)}: «${(before ?? '').trim() || 'vacío'}» → «${after.trim()}»${detail ? ` (${detail})` : ''}`,
    );
  if (rows.length > 12) lines.push(`…y ${rows.length - 12} más.`);
  notice(`${title} Pulsa otra vez para confirmar:\n${lines.join('\n')}`, true);
}

// ---------- Tabs (ARIA tabs pattern: one is always selected; ←/→, Home and End move between them) ----------
/** @type {HTMLButtonElement[]} */
let tabs = []; // found by initTabs
/** @type {Record<string, () => void>} */
const onShow = {}; // tab id → function run when that tab is shown
/** @param {string} id @param {() => void} fn */
export const onTabShown = (id, fn) => {
  onShow[id] = fn;
};
/** @param {HTMLElement} tab */
export function selectTab(tab) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $(/** @type {PageId} */ (t.getAttribute('aria-controls'))).hidden = !on; // $() checks it
  }
  onShow[tab.id]?.();
}
export function initTabs() {
  tabs = [.../** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('[role=tab]'))];
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t));
    t.addEventListener('keydown', e => {
      const n = tabs.length;
      /** @type {Record<string, HTMLButtonElement>} */
      const keys = { ArrowRight: tabs[(i + 1) % n], ArrowLeft: tabs[(i - 1 + n) % n], Home: tabs[0], End: tabs[n - 1] };
      const next = keys[e.key];
      if (!next) return;
      e.preventDefault();
      next.focus();
      selectTab(next);
    });
  });
}

// ---------- Tooltips: on hover (with a delay) or on keyboard focus ----------
/** @param {HTMLElement} node @param {string} text @param {Element} target the element that describes it to assistive technology */
export function setTip(node, text, target = node) {
  node.dataset.tip = text;
  target.setAttribute('aria-description', text);
}
/** @template {HTMLElement} T @param {T} node @param {string | undefined} text @returns {T} */
export const withTip = (node, text) => {
  if (text) setTip(node, text);
  return node;
};

/**
 * The element that matches selector, from an event's target up; none when the target is not an element (the document).
 * @param {EventTarget | null} target always set while an event is dispatched
 * @param {string} selector
 * @returns {HTMLElement | null | undefined}
 */
export const closest = (target, selector) =>
  /** @type {Partial<HTMLElement>} */ (/** @type {unknown} */ (target)).closest?.(selector);

/**
 * The first element under root that matches selector, or null; for selectors that match only HTML elements (not
 * the icons' SVG).
 * @param {ParentNode} root
 * @param {string} selector
 */
export const find = (root, selector) => /** @type {HTMLElement | null} */ (root.querySelector(selector));

/** @type {HTMLDivElement} */
let tip; // made by initTooltips
/** @type {ReturnType<typeof setTimeout> | undefined} */
let tipTimer;
/** @type {HTMLElement | null | undefined} */
let tipFor = null;
let quiet = false;
/** @param {HTMLElement} node */
function showTip(node) {
  tipFor = node;
  tip.textContent = String(node.dataset.tip);
  tip.hidden = false;
  tip.style.removeProperty('display'); // some browser extensions hide it on page load
  const r = node.getBoundingClientRect(),
    t = tip.getBoundingClientRect();
  const below = r.bottom + 8 + t.height < innerHeight;
  tip.style.top = `${below ? r.bottom + 8 : r.top - 8 - t.height}px`;
  tip.style.left = `${Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2))}px`;
}
export function hideTip() {
  clearTimeout(tipTimer);
  tipFor = null;
  tip.hidden = true;
}
// focus moved by code that must not show the tooltip (arrow keys on the grid: it would cover the next row)
/** @param {HTMLElement | null} node */
export function focusQuietly(node) {
  quiet = true;
  node?.focus();
  quiet = false;
}
export function initTooltips() {
  tip = Object.assign(document.createElement('div'), { id: 'tip', role: 'tooltip', hidden: true });
  document.body.append(tip);
  document.addEventListener('pointerover', e => {
    const node = closest(e.target, '[data-tip]');
    if (node === tipFor) return;
    hideTip();
    if (node) tipTimer = setTimeout(() => showTip(node), 350);
  });
  document.addEventListener('pointerleave', hideTip);
  document.addEventListener('pointerdown', hideTip);
  document.addEventListener('focusin', e => {
    // keyboard focus only: with the mouse it already shows on hover
    const target = /** @type {HTMLElement} */ (e.target); // focus goes to elements only
    const node = !quiet && target.matches(':focus-visible') && closest(target, '[data-tip]');
    node ? showTip(node) : hideTip();
  });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') hideTip();
  });
  addEventListener('scroll', hideTip, true);
}
