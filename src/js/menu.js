// Context menu of a preset in the «Mandos» list or the «Presets» grid (right click, or the Menu key on it).
import { state } from './state.js';
import { $, el, slotLabel, selectTab, hideTip, closest, must, find } from './ui.js';
import { exportPhb } from './editor.js';
import { planEntry, entryPreset, revealCurrent, isFav, toggleFav, setGridMode } from './presets.js';
import { setCompare } from './compare.js';
import { playRiff } from './riff.js';
/** @import { Entry } from './plan.js' */

/** @type {HTMLDivElement | null} */
let menu = null;
/** @type {HTMLButtonElement | null} */
let returnFocus = null;

function closeMenu(refocus = false) {
  menu?.remove();
  menu = null;
  if (refocus) returnFocus?.focus();
}

/** «Comparar» with what a slot shows: the pedal's preset (by its slot today) or the .phb brought from the repo. @param {Entry} e */
const compareValue = e => (e.empty ? null : e.file ? `f:${e.file}` : `p:${e.id}`);

/** @param {HTMLElement} ul @param {HTMLElement} li @param {number} x @param {number} y */
function presetMenu(ul, li, x, y) {
  const s = Number(li.dataset.slot),
    e = planEntry(s),
    p = must(entryPreset(e)); // the menu opens on a slot the list shows
  const grid = ul.id === 'preset-grid',
    cmp = compareValue(e);
  const select = () => must(li.querySelector('button')).click(); // like a click: the pedal changes to that preset
  /** @type {([label: string, run: () => void, disabled?: boolean, className?: string] | null)[]} */
  const items = [
    // [text, action, disabled, class]; null = separator
    [
      grid ? 'Seleccionar e ir a Mandos' : 'Seleccionar e ir a Presets',
      () => {
        select();
        selectTab($(grid ? 'tab-editor' : 'tab-grid'));
        if (grid) revealCurrent();
        else $('preset-grid').querySelector(`[data-slot="${s}"]`)?.scrollIntoView({ block: 'center' });
      },
    ],
    [
      'Seleccionar y escucharlo con el riff',
      () => {
        select();
        playRiff();
      },
    ],
    [
      'Ver los parecidos',
      () => {
        select();
        setGridMode('similar');
        selectTab($('tab-grid'));
      },
    ],
    null,
    [isFav(p) ? '★ Quitar de favoritos' : '☆ Marcar como favorito', () => toggleFav(p), state.factoryView || !p.raw],
    null,
    // the three «Comparar» options are disabled when the slot has nothing to compare (cmp is null)
    ['Comparar como A', () => setCompare('a', must(cmp)), !cmp],
    ['Comparar como B', () => setCompare('b', must(cmp)), !cmp],
    [
      'Comparar con el que editas',
      () => {
        setCompare('a', 'cur');
        setCompare('b', must(cmp));
        selectTab($('tab-compare'));
      },
      !cmp,
    ],
    null,
    ['Exportar .phb', () => exportPhb(p)],
    ['Vaciar el hueco…', () => must(find(li, '.trash')).click(), !(state.device && state.formatOk), 'erase'],
  ];
  closeMenu();
  returnFocus = li.querySelector('button');
  const m = el('div', 'ctx');
  m.setAttribute('role', 'menu');
  m.setAttribute('aria-label', `${slotLabel(s)} ${p.name.trim()}`);
  m.append(el('p', '', `${slotLabel(s)} · ${p.name.trim()}`));
  for (const item of items) {
    if (!item) {
      m.append(el('hr'));
      continue;
    }
    const [label, run, disabled = false, className = ''] = item;
    const b = Object.assign(el('button', className, label), { type: 'button', disabled });
    b.setAttribute('role', 'menuitem');
    b.addEventListener('click', () => {
      closeMenu();
      run();
    });
    m.append(b);
  }
  m.addEventListener('keydown', ev => {
    // arrows between the options; Escape or Tab close it
    const buttons = [...m.querySelectorAll('button:not(:disabled)')],
      i = buttons.indexOf(/** @type {Element} */ (document.activeElement));
    /** @type {Record<string, Element | undefined>} */
    const keys = {
      ArrowDown: buttons[(i + 1) % buttons.length],
      ArrowUp: buttons.at(i - 1),
      Home: buttons[0],
      End: buttons.at(-1),
    };
    const next = /** @type {HTMLButtonElement | undefined} */ (keys[ev.key]);
    if (next) {
      ev.preventDefault();
      next.focus();
    } else if (ev.key === 'Escape' || ev.key === 'Tab') {
      ev.preventDefault();
      closeMenu(true);
    }
  });
  document.body.append(m);
  const r = m.getBoundingClientRect(); // always inside the window
  m.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  m.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  menu = m;
  /** @type {HTMLButtonElement | null} */ (m.querySelector('button:not(:disabled)'))?.focus();
}

export function initMenu() {
  for (const ul of [$('preset-grid'), $('device-list')])
    ul.addEventListener('contextmenu', ev => {
      const li = closest(ev.target, 'li[data-slot]');
      if (!li) return;
      ev.preventDefault();
      hideTip();
      // with the keyboard (Menu key) there is no mouse position: it opens next to the preset
      const r = li.getBoundingClientRect(),
        kb = !ev.clientX && !ev.clientY;
      presetMenu(ul, li, kb ? r.left + 12 : ev.clientX, kb ? r.bottom : ev.clientY);
    });
  document.addEventListener(
    'pointerdown',
    ev => {
      if (menu && !menu.contains(/** @type {Node} */ (ev.target))) closeMenu();
    },
    true,
  );
  document.addEventListener('scroll', () => closeMenu(), true);
  addEventListener('blur', () => closeMenu());
  addEventListener('resize', () => closeMenu());
}
