// Architecture rules of src/js, checked on the source: the pure core stays pure, every field of the shared state is
// changed only by the owner that state.js names for it, the drum box's only in drumbox.js, and every colour is a :root
// token of style.css.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../src/js/', import.meta.url);
const sources = Object.fromEntries(
  readdirSync(dir)
    .filter(f => f.endsWith('.js'))
    .map(f => [f, readFileSync(new URL(f, dir), 'utf8').replace(/\/\/.*$/gm, '')]),
); // without comments
const PURE = ['catalog.js', 'codec.js', 'analysis.js', 'plan.js', 'help.js', 'mixer.js', 'pattern.js'];
/** @param {string} src */
const imports = src => [...src.matchAll(/from '\.\/([\w-]+\.js)'/g)].map(m => m[1]);

test('the pure modules import only pure modules and use no browser API', () => {
  for (const f of PURE) {
    assert.deepEqual(
      imports(sources[f]).filter(m => !PURE.includes(m)),
      [],
      f,
    );
    assert.doesNotMatch(sources[f], /\b(document|window|navigator|localStorage|fetch|setTimeout)\b/, f);
  }
});

test('no module imports itself through other modules', () => {
  /** @type {string[]} */
  const cycles = [],
    explored = new Set();
  /** @param {string} f @param {string[]} path @returns {unknown} */
  const visit = (f, path) => {
    if (path.includes(f)) return cycles.push([...path.slice(path.indexOf(f)), f].join(' → '));
    if (explored.has(f)) return;
    for (const m of imports(sources[f])) visit(m, [...path, f]);
    explored.add(f);
  };
  for (const f of Object.keys(sources).sort()) visit(f, []);
  assert.deepEqual(cycles, []);
});

test('every field of the shared state is changed only by its owner', () => {
  const owners = Object.fromEntries(
    [...readFileSync(new URL('state.js', dir), 'utf8').matchAll(/^\s+(\w+):.*\/\/ \[([\w.]+)\]/gm)].map(m => [
      m[1],
      m[2],
    ]),
  );
  assert.deepEqual(Object.keys(owners), ['device', 'presets', 'current', 'formatOk', 'factoryView', 'rhythm']);
  const writes = /\bstate\.(\w+)[\w.[\]]*\s*(?:[-+]?=(?!=)|\+\+|--)|Object\.assign\(\s*state\.(\w+)/g;
  const offenders = Object.entries(sources).flatMap(([f, src]) =>
    [...src.matchAll(writes)]
      .map(m => m[1] ?? m[2])
      .filter(field => owners[field] !== f)
      .map(field => `${f} changes state.${field}`),
  );
  assert.deepEqual(offenders, []);
});

test('the state of the drum box is changed only in drumbox.js', () => {
  const writes = /\bbox\.(\w+)[\w.[\]]*\s*(?:[-+]?=(?!=)|\+\+|--)|Object\.assign\(\s*box\b/g;
  const offenders = Object.entries(sources)
    .filter(([f]) => f !== 'drumbox.js')
    .flatMap(([f, src]) => [...src.matchAll(writes)].map(m => `${f} changes box.${m[1] ?? ''}`));
  assert.deepEqual(offenders, []);
});

test('the modules write no colour of their own: every var() they use is a :root token of style.css', () => {
  const root = readFileSync(new URL('../style.css', dir), 'utf8').match(/^:root \{([^}]*)\}/m)?.[1];
  assert.ok(root, 'style.css has no :root block');
  const tokens = new Set([...root.matchAll(/^\s*(--[\w-]+):/gm)].map(m => m[1]));
  const offenders = Object.entries(sources).flatMap(([f, src]) => [
    ...[...src.matchAll(/'(#[\da-f]{3,8})'|\b(?:rgb|hsl)a?\(/gi)]
      .filter(m => !['#000', '#fff'].includes(m[1])) // black and white only darken or lighten a token in color-mix()
      .map(m => `${f} writes ${m[0]}`),
    ...[...src.matchAll(/var\((--[\w-]+)\)/g)].filter(m => !tokens.has(m[1])).map(m => `${f} uses ${m[1]}`),
  ]);
  assert.deepEqual(offenders, []);
});
