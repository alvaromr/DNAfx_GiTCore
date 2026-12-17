// What the drum box has: its two patterns, tempo and song, kept in the browser. sequencer.js and song.js read it
// here and change it only through change(), which saves it, or follow(), which does not.
import { completed, emptyPattern } from './pattern.js';

/** The two parts, each a pattern of the box. */
export const PARTS = /** @type {const} */ ([
  ['pattern', 'Estrofa'],
  ['chorus', 'Estribillo'],
]);
/** @typedef {(typeof PARTS)[number][0]} Part */
/** @typedef {{ part: Part, bars: number }} Block */

export const box = {
  pattern: emptyPattern(),
  chorus: emptyPattern(),
  part: /** @type {Part} */ ('pattern'), // the one shown
  bpm: 120,
  chain: false, // play the song instead of looping the part shown
  song: /** @type {Block[]} */ ([
    { part: 'pattern', bars: 4 },
    { part: 'chorus', bars: 4 },
  ]),
};

/** @type {(() => void)[]} */
let views = [];
/** @type {(key: string, value: unknown) => void} */
let store;

/**
 * Takes what was saved. What was saved before the box had some field, or some sound, keeps its default.
 * @param {(key: string, fallback: typeof box) => Partial<typeof box>} load
 * @param {(key: string, value: unknown) => void} save
 */
export function loadBox(load, save) {
  Object.assign(box, load('seq', box));
  box.pattern = completed(box.pattern);
  box.chorus = completed(box.chorus);
  store = save;
  views = [];
}

/** Shows the part the song plays, without saving it: it is not a choice of the user. @param {Part} part */
export function follow(part) {
  box.part = part;
}

/** @param {() => void} render called after each change */
export const onChange = render => views.push(render);

/** @param {Partial<typeof box>} patch */
export function change(patch) {
  Object.assign(box, patch);
  store('seq', box);
  for (const render of views) render();
}
