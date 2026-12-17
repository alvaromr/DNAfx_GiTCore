// The song of the drum box: the blocks of verse and chorus that «Encadenar» plays one after another, each some
// bars long. They are reordered by dragging them, or with Alt and the arrows.
import { $, el, must } from './ui.js';
import { PARTS, box, change, onChange } from './drumbox.js';
/** @import { Part } from './drumbox.js' */

const MAX_BARS = 16;
/** @type {number | null} the block being dragged */
let dragged = null;

/** @param {number} from @param {number} to */
function move(from, to) {
  if (to < 0 || to >= box.song.length) return;
  const song = [...box.song];
  song.splice(to, 0, ...song.splice(from, 1));
  change({ song });
}

/** @param {number} i */
const blockNode = i => /** @type {HTMLElement} */ ($('seq-song').children[i]);

/** Marks the block that sounds, or none (-1). @param {number} playing */
export function markBlock(playing) {
  for (const [i, node] of [...$('seq-song').children].entries()) node.classList.toggle('now', i === playing);
}

/** @param {import('./drumbox.js').Block} block @param {number} i */
function item(block, i) {
  const name = must(PARTS.find(([part]) => part === block.part))[1];
  const li = Object.assign(el('li'), { draggable: true, tabIndex: 0 });
  li.dataset.part = block.part;
  const bars = Object.assign(el('input'), {
    type: 'number',
    min: '1',
    max: String(MAX_BARS),
    value: String(block.bars),
  });
  bars.setAttribute('aria-label', `Compases de ${name}`);
  bars.addEventListener('change', () => {
    const value = Math.min(MAX_BARS, Math.max(1, Math.round(+bars.value || block.bars)));
    change({ song: box.song.map((b, k) => (k === i ? { ...b, bars: value } : b)) });
  });
  const remove = Object.assign(el('button', '', '×'), { type: 'button' });
  remove.setAttribute('aria-label', `Quitar ${name}`);
  remove.addEventListener('click', () => change({ song: box.song.filter((_, k) => k !== i) }));
  li.append(el('span', '', name), bars, el('small', '', 'compases'), remove);
  li.addEventListener('dragstart', () => {
    dragged = i;
  });
  li.addEventListener('dragover', event => {
    if (dragged !== null) event.preventDefault(); // a block can be dropped here
  });
  li.addEventListener('drop', event => {
    event.preventDefault();
    if (dragged === null) return;
    const from = dragged;
    dragged = null;
    move(from, i);
  });
  li.addEventListener('keydown', event => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!event.altKey || !by) return;
    event.preventDefault();
    move(i, i + by);
    blockNode(Math.min(box.song.length - 1, Math.max(0, i + by))).focus();
  });
  return li;
}

function render() {
  $('seq-chain').setAttribute('aria-pressed', String(box.chain));
  $('seq-song').replaceChildren(...box.song.map(item));
}

export function initSong() {
  $('seq-chain').addEventListener('click', () => change({ chain: !box.chain }));
  /** @param {Part} part */
  const add = part => change({ song: [...box.song, { part, bars: 4 }] });
  $('seq-add-verse').addEventListener('click', () => add('pattern'));
  $('seq-add-chorus').addEventListener('click', () => add('chorus'));
  onChange(render);
  render();
}
