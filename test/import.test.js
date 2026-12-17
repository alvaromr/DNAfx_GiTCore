// Importing a module sets nothing up: the page, the browser storage and the audio are touched only by the init
// functions that app.js calls, so that a module can be loaded without starting the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { openDom } from './page.js';

test('importing any module of src/js but app.js reads no storage, changes no page and makes no audio', async () => {
  /** @type {string[]} */
  const reads = [];
  const page = openDom({
    localStorage: {
      getItem: key => {
        reads.push(key);
        return null;
      },
      setItem: () => {},
    },
  });
  let audios = 0;
  globalThis.Audio = /** @type {typeof Audio} */ (
    /** @type {unknown} */ (
      class {
        constructor() {
          audios++;
        }
      }
    )
  );
  const before = page.document.documentElement.outerHTML;
  const modules = readdirSync(new URL('../src/js/', import.meta.url)).filter(f => f.endsWith('.js') && f !== 'app.js');
  for (const f of modules) await import(`../src/js/${f}`);
  assert.deepEqual(reads, []);
  assert.equal(audios, 0);
  assert.equal(page.document.documentElement.outerHTML, before);
});
