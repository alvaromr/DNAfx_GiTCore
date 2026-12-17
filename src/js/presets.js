// The preset list of «Mandos» and the grid of «Presets»: the same 200 slots with a different look (and their own
// filter). The grid also colours the presets by category and filters them with its legend. In both, presets are
// reordered by dragging; nothing is written until «Aplicar».
import { state } from './state.js';
import { CAT, MODS, SLOTS } from './catalog.js';
import { encodeRecord, EMPTY_PRESET, phbToPreset } from './codec.js';
import { HELP } from './help.js';
import {
  GREY,
  presetSummary,
  presetModels,
  paletteColor,
  blockCategory,
  GAIN_LEVELS,
  gainCategory,
  recordBody,
  EMPTY_BODY,
  originCategory,
  SIMILAR_LEVELS,
  similarCategory,
} from './analysis.js';
import * as reorder from './plan.js';
import { listRepoFiles, fetchRepoPhb } from './repo.js';
import {
  $,
  el,
  slotLabel,
  count,
  notice,
  confirmNotice,
  CONFIRM_MS,
  setTip,
  selectTab,
  focusQuietly,
  load,
  save,
  must,
  closest,
  find,
  errorMessage,
} from './ui.js';
import { selectPreset, loadPreset, loadRepoPreset } from './editor.js';
/** @import { Factory, Category } from './analysis.js' */
/** @import { Preset } from './codec.js' */
/** @import { Entry, Plan, Zone } from './plan.js' */

/**
 * What the lists ask of the session, which imports them, handed over by app.js: importing it back would make a cycle.
 * @typedef {object} PresetsLinks
 * @property {() => Factory | null} factory the factory copy, for the «Origen» colours; null = not loaded
 * @property {(targets: [id: number, record: Uint8Array][], what: string) => Promise<boolean>} writeAndVerify
 */
/** @type {PresetsLinks} */
let links;

// ---------- Lists ----------
// The grid, whose cards cost the most to build, is rendered only while «Presets» is shown: hidden, nobody sees it.
// A change while it is hidden empties it, as a render would replace it (nothing in it, such as an armed trash,
// outlives the change), and showing it renders it (showGrid), without touching the list.
let gridStale = true; // the grid does not show the last change (index.html starts it empty)
export function renderDeviceList() {
  renderList('device-list', 'filter', false);
  if (!$('panel-grid').hidden) renderGrid();
  else if (!gridStale) {
    $('preset-grid').replaceChildren();
    gridStale = true;
  }
  // the repo presets can only be dragged with the pedal connected, like the ones in the lists
  repoButtons().forEach(b => {
    b.draggable = !!state.device;
  });
}
/** «Presets» shown: the grid, if it missed a change. */
export function showGrid() {
  if (gridStale) renderGrid();
}
function renderGrid() {
  renderList('preset-grid', 'grid-filter', true);
  gridStale = false;
}
// Presets that do not match the filters are dimmed in the grid (or hidden, with «Ocultar el resto») and hidden in
// the list
/** @param {'device-list' | 'preset-grid'} listId @param {'filter' | 'grid-filter'} filterId @param {boolean} grid */
function renderList(listId, filterId, grid) {
  const q = $(filterId).value.trim().toLowerCase();
  const colorOf = grid ? GRID_MODES[gridView.mode].of : undefined;
  /** @type {[of: (p: Preset) => Category, names: string[]][]} */
  const facets = grid
    ? Object.entries(gridView.filters).map(([m, names]) => [must(GRID_MODES[m].of), names]) // only modes with of
    : [];
  /** @type {HTMLLIElement[]} */
  const items = [];
  /** @type {Counts} */
  const counts = {};
  /** @type {[li: HTMLLIElement, category: string][]} */
  const tinted = [];
  let matches = 0;
  for (let s = 1; s <= SLOTS; s++) {
    const e = planEntry(s);
    const p = entryPreset(e);
    if (!p) continue;
    const cat = colorOf?.(p);
    if (cat) {
      counts[cat[0]] ??= { color: cat[1], n: 0 };
      counts[cat[0]].n++;
    }
    const match =
      (!q ||
        p.name.toLowerCase().includes(q) ||
        slotLabel(s).toLowerCase().includes(q) ||
        (grid && presetModels(p).some(m => m.toLowerCase().includes(q)))) &&
      facets.every(([of, names]) => names.includes(of(p)[0]));
    matches += Number(match);
    if (!match && (!grid || gridView.hide)) continue;
    const li = deviceItem(s, e, p, grid);
    if (cat) tinted.push([li, cat[0]]);
    // the category also in words, not only by its colour
    if (cat) must(li.querySelector('.num')).textContent += ` · ${cat[0]}${cat[2] ? ` · ${cat[2]}` : ''}`;
    li.classList.toggle('dim', !match);
    items.push(li);
  }
  // categories with no colour of their own (models of a block): palette colours in the order of the legend
  const names = grid ? legendNames(counts) : [];
  let k = 0;
  for (const name of names) counts[name].color ??= paletteColor(k++);
  for (const [li, name] of tinted) {
    li.classList.add('tinted');
    li.style.setProperty('--cat', must(counts[name].color)); // every category has one by now
  }
  $(listId).replaceChildren(
    ...(items.length
      ? items
      : [
          el(
            'li',
            'empty',
            state.presets.length ? 'Sin coincidencias.' : state.device ? 'Leyendo presets…' : 'Conecta la pedalera.',
          ),
        ]),
  );
  if (grid) renderGridLegend(counts, names, matches);
}
/** @type {() => NodeListOf<HTMLButtonElement>} */
const repoButtons = () => document.querySelectorAll('#repo-list button, #grid-repo button');

/** What a slot will hold: a preset brought from the repo or emptied, or a preset of the pedal (if it was read). @param {Entry} e @returns {Preset | undefined} */
export const entryPreset = e => (e.preset ? e.preset : state.presets[e.id]);

/** @param {number} s @param {Entry} e @param {Preset} p */
function deviceItem(s, e, p, grid = false) {
  const open = () => (e.preset ? loadPreset(structuredClone(e.preset), e.file ?? 'Preset vacío') : selectPreset(e.id));
  const [li, b] = listItem(slotLabel(s), p.name, open, !e.preset && e.id === state.current.id);
  b.draggable = !!state.device; // without the pedal there is no reordering (it could not be written)
  if (grid) {
    b.append(el('span', 'sub', presetSummary(p) || 'sin ampli ni pedal'));
    setTip(b, `Bloques encendidos: ${presetModels(p).join(' · ') || 'ninguno'}`);
    b.addEventListener('dblclick', () => selectTab($('tab-editor'))); // double click: edit it in «Mandos»
  }
  if (e.preset || e.id !== s) {
    b.classList.add('moved');
    b.append(
      el(
        'span',
        'tag',
        e.empty ? 'vaciado' : e.file ? 'del repo' : `${e.copy ? 'copia de' : 'antes'} ${slotLabel(e.id)}`,
      ),
    );
  }
  if (grid) {
    const fav = isFav(p);
    const star = Object.assign(el('button', 'fav', fav ? '★' : '☆'), { type: 'button' });
    star.hidden = state.factoryView || !p.raw;
    star.setAttribute('aria-pressed', String(fav));
    star.setAttribute('aria-label', `Favorito: ${p.name.trim()}`);
    setTip(
      star,
      'Marca o quita este preset de tus favoritos (se guardan en este navegador). Para verlos, «Favoritos» arriba.',
    );
    star.addEventListener('click', () => {
      toggleFav(p);
      find($('preset-grid'), `[data-slot="${s}"] .fav`)?.focus();
    });
    li.append(star);
  }
  li.append(trashButton(s, p));
  b.addEventListener('dragstart', ev => {
    // dropped on the container (dropTarget): centre = copy, edge = move
    const dt = must(ev.dataTransfer); // always set on a drag event
    dt.setData('text/x-dnafx-slot', String(s));
    dt.effectAllowed = 'copyMove';
  });
  b.addEventListener('keydown', ev => {
    // Alt+arrows moves the preset one slot (back ↑/←, forward ↓/→)
    const to = s + (ARROW_STEPS[ev.key] ?? 0);
    if (!ev.altKey || !state.device || to === s || to < 1 || to > SLOTS) return;
    ev.preventDefault();
    // the list is rendered again: the focus goes back to the same one
    const list = /** @type {'device-list' | 'preset-grid'} */ (must(li.parentElement).id);
    movePreset(s, to);
    find($(list), `[data-slot="${to}"] button`)?.focus();
  });
  li.dataset.slot = String(s);
  return li;
}
/** @type {Record<string, number>} */
const ARROW_STEPS = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };

/** @param {string} num @param {string} name @param {() => void} onClick @returns {[HTMLLIElement, HTMLButtonElement]} */
function listItem(num, name, onClick, current = false) {
  const li = el('li');
  const b = Object.assign(el('button'), { type: 'button' });
  b.setAttribute('aria-current', String(current));
  b.append(el('span', 'num', num), el('span', '', name));
  b.addEventListener('click', onClick);
  li.append(b);
  return [li, b];
}

// Brings the current preset to the middle of the list if it is out of view; if it can be seen, the list stays still
export function revealCurrent() {
  const item = document.querySelector('#device-list [aria-current=true]');
  if (!item) return;
  const r = item.getBoundingClientRect(),
    a = must(document.querySelector('aside')).getBoundingClientRect();
  if (r.top < a.top || r.bottom > a.bottom) item.scrollIntoView({ block: 'center' });
}

// The .phb presets of the repo, in «Mandos» and in «Presets»
export async function renderRepoList() {
  const lists = [$('repo-list'), $('grid-repo')];
  /** @param {string} text */
  const say = text => {
    for (const ul of lists) ul.replaceChildren(el('li', 'empty', text));
  };
  let files;
  try {
    files = await listRepoFiles();
  } catch (err) {
    // the server is down, or it failed: the cause goes to the console
    console.error('Could not read the list of presets:', err);
    return say('Arranca el servidor con pnpm serve para verlos.');
  }
  if (!files.length) return say('No hay presets en data/presets/.');
  for (const ul of lists)
    ul.replaceChildren(
      ...files.map(f => {
        const [li, b] = listItem('', f.replace(/\.phb$/, ''), () => loadRepoPreset(f));
        b.draggable = !!state.device; // can be dragged to a slot of the pedal (when connected)
        b.addEventListener('dragstart', ev => must(ev.dataTransfer).setData('text/x-dnafx-file', f));
        return li;
      }),
    );
}

// ---------- Favourites ----------
// { slot: name } in this browser. With the name, the star does not jump to another preset if the slot changes outside
// the dashboard (official editor, reset, restore); reordering moves them along (applyPlan).
const FAV_KEY = 'dnafx-favoritos';
/** @type {Record<number, string>} */
let favs = {}; // read by initPresets
const saveFavs = () => save(FAV_KEY, favs);
// Only presets read from the pedal (the ones brought from the repo or emptied in a reorder have no raw); a preset
// with raw was read from a slot, so it has its id
/** @param {Preset} p */
export const isFav = p => !state.factoryView && !!p.raw && favs[/** @type {number} */ (p.id)] === p.name.trim();
/** The star and the menu offer it only for presets read from the pedal. @param {Preset} p */
export function toggleFav(p) {
  const id = /** @type {number} */ (p.id);
  if (isFav(p)) delete favs[id];
  else favs[id] = p.name.trim();
  saveFavs();
  renderDeviceList();
}
/** @param {number} id @param {string} name */
export function renameFavorite(id, name) {
  // still a favourite after a rename
  if (favs[id] == null) return;
  favs[id] = name.trim();
  saveFavs();
}

// ---------- Grid colours and filters ----------
// Each mode sorts the presets into categories [name, colour] (analysis.js). The legend counts the 200 slots (with
// the pending reorder) and every category is also a filter; the filters of different modes are combined.
// of = preset → [category, colour, text for the card]; order = fixed order of the legend (otherwise by number of
// presets); filter() = filter set when the mode is chosen, if it had none
/**
 * @typedef {{ label: string, tip: string, of?: (p: Preset) => Category, order?: string[],
 *   filter?: () => string[] | null }} GridMode
 * @typedef {Record<string, { color: string | null, n: number }>} Counts presets per category, with its colour
 */
/** @type {Record<string, GridMode>} */
const GRID_MODES = {
  none: {
    label: 'Sin color',
    tip: 'Tarjetas sin color. Los filtros que tengas puestos en otros modos siguen activos.',
  },
  fav: {
    label: 'Favoritos',
    of: p => (isFav(p) ? ['Favorito', 'var(--fav)'] : ['Resto', GREY]),
    order: ['Favorito', 'Resto'],
    filter: () => (Object.keys(favs).length ? ['Favorito'] : null),
    tip: 'Tus favoritos: márcalos con la estrella de cada tarjeta. Se guardan en este navegador y siguen al preset cuando lo cambias de hueco. Al elegirlo, si tienes alguno, filtra «Favorito»; pulsa «Resto» para ver los que no lo son.',
  },
  gain: {
    label: 'Ganancia',
    of: gainCategory,
    order: [...GAIN_LEVELS.map(([n]) => n), 'Acústico', 'Sin ampli'],
    tip: 'Ganancia estimada: canal y GAIN del ampli más el tipo de pedal DS/OD. Es orientativa; la última palabra la tiene tu oído.',
  },
  origin: {
    label: 'Origen',
    of: p => originCategory(p, links.factory()),
    order: ['De fábrica', 'Fábrica retocado', 'Tuyo', 'Vacío', 'Sin copia de fábrica'],
    tip: 'Compara cada preset con la copia de fábrica (src/factory/dnafx-backup-de-fabrica.json): de fábrica sin tocar (esté en el hueco que esté), fábrica retocado (mismo nombre, otros ajustes), tuyo o vacío. Útil para decidir cuáles borrar.',
  },
  similar: {
    label: 'Parecidos',
    of: p => similarCategory(state.current, p),
    order: SIMILAR_LEVELS.map(([n]) => n),
    filter: () => ['Muy parecido', 'Parecido'],
    tip: 'Cuánto se parece cada preset al seleccionado (borde ámbar), por cómo suena: ganancia 35 %, ampli 20 % (mismo modelo, o 12 % si es de la misma marca), medios del ampli 8 %, pedal DS/OD 10 %, modulación 10 %, delay 7 %, reverb 5 % y wah 5 %. Cada tarjeta muestra su porcentaje. Sigue a la selección: pulsa otra tarjeta y se recalcula. Al elegirlo filtra «Muy parecido» y «Parecido».',
  },
  ...Object.fromEntries(
    MODS.map(([mod], i) => [
      mod,
      {
        label: mod,
        of: p => blockCategory(i, p),
        tip: `Modelo del bloque ${mod} de cada preset; gris = apagado. ${HELP.modules[mod]}`,
      },
    ]),
  ),
};

const GRID_KEY = 'dnafx-grid'; // mode, filters and «Ocultar el resto»: preferences of this browser
/** @type {{ mode: string, filters: Record<string, string[]>, hide: boolean }} */
const gridView = { mode: 'gain', filters: {}, hide: false };
function loadGridView() {
  Object.assign(gridView, load(GRID_KEY, {}));
  if (!GRID_MODES[gridView.mode]) gridView.mode = 'gain';
  for (const m in gridView.filters) if (!GRID_MODES[m]?.of) delete gridView.filters[m];
}
const saveGridView = () => save(GRID_KEY, gridView);

/** @param {string} mode */
export function setGridMode(mode) {
  gridView.mode = mode;
  const preset = GRID_MODES[mode].filter?.();
  if (preset) gridView.filters[mode] ??= preset;
  saveGridView();
  renderDeviceList();
}

/** Order of the legend: the fixed one of the mode, or by number of presets; «apagado» last. @param {Counts} counts */
function legendNames(counts) {
  const def = GRID_MODES[gridView.mode];
  for (const name of gridView.filters[gridView.mode] ?? []) counts[name] ??= { color: GREY, n: 0 }; // a marked one shows even with none left
  /** @param {string} name */
  const rank = name => (def.order ? def.order.indexOf(name) : name === 'apagado' ? Infinity : -counts[name].n);
  return Object.keys(counts).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** @param {Counts} counts @param {string[]} names @param {number} matches */
function renderGridLegend(counts, names, matches) {
  const { mode, filters } = gridView;
  const selected = filters[mode] ?? [];
  for (const b of $('grid-modes').querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    b.toggleAttribute('data-filtered', !!filters[must(b.dataset.mode)]);
  }
  const filtering = Object.keys(filters).length > 0 || $('grid-filter').value.trim() !== '';
  $('grid-clear').hidden = !filtering;
  const active = /** @type {HTMLElement} */ (document.activeElement); // the body when nothing has the focus
  const focused = $('grid-legend').contains(active) && active.dataset.cat;
  $('grid-legend').replaceChildren(
    ...names.map(name => {
      const b = Object.assign(el('button'), { type: 'button' });
      b.dataset.cat = name;
      b.style.setProperty('--cat', must(counts[name].color));
      b.setAttribute('aria-pressed', String(selected.includes(name)));
      b.append(name, el('span', 'count', counts[name].n));
      const model = CAT[mode] && HELP.models[mode][CAT[mode].models.indexOf(name)]; // in the block modes, the gear it models
      setTip(
        b,
        `${model ? `${model} ` : ''}Pulsa para ver solo estos (${counts[name].n}); puedes marcar varios. Otra vez, para quitar el filtro.`,
      );
      b.addEventListener('click', () => toggleFacet(name));
      return b;
    }),
    ...(filtering && state.presets.length ? [el('span', 'matches', `${matches} de 200 coinciden`)] : []),
  );
  if (focused) [...$('grid-legend').querySelectorAll('button')].find(b => b.dataset.cat === focused)?.focus();
}

/** Marks or unmarks a category of the current mode as a filter. @param {string} name */
function toggleFacet(name) {
  const selected = new Set(gridView.filters[gridView.mode]);
  selected.has(name) ? selected.delete(name) : selected.add(name);
  if (selected.size) gridView.filters[gridView.mode] = [...selected];
  else delete gridView.filters[gridView.mode];
  saveGridView();
  renderDeviceList();
}

// ---------- Reordering the pedal ----------
// The pending plan (plan.js; null = no changes). Nothing is written until «Aplicar».
/** @type {Plan | null} */
let plan = null;
let planArmed = false;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let planArmTimer;
/** @param {number} s @returns {Entry} */
export const planEntry = s => (plan ? plan[s - 1] : { id: s });
const planChanges = () => reorder.planChanges(plan);
/** @param {Entry} e */
const planDetail = e =>
  e.empty ? 'vaciado' : e.file ? `del repo: ${e.file}` : `${e.copy ? 'copia' : 'viene'} de ${slotLabel(e.id)}`;
const ensurePlan = () => (plan ??= reorder.newPlan());

/** @param {number} from @param {number} to */
function movePreset(from, to) {
  if (from === to) return;
  reorder.movePreset(ensurePlan(), from, to);
  afterPlanChange();
}

/** @param {number} from @param {number} to */
function copyPreset(from, to) {
  if (from === to) return;
  reorder.copyPreset(ensurePlan(), from, to);
  afterPlanChange();
}

/** @param {Entry} entry @param {number} at */
function insertEntry(entry, at) {
  /** @param {Entry} e */
  const isEmpty = e => {
    const p = entryPreset(e);
    return !p || recordBody(p) === EMPTY_BODY;
  };
  const lost = reorder.insertEntry(ensurePlan(), entry, at, isEmpty);
  afterPlanChange();
  if (lost)
    notice(
      `No hay ningún hueco vacío detrás de ${slotLabel(at)}: al aplicar se pierde «${must(entryPreset(lost)).name.trim()}», que estaba en P200.`,
      true,
    );
}

/** A .phb of the repo replaces the slot, or is inserted there. @param {string} file @param {number} to */
async function placeRepoPreset(file, to, replace = true) {
  const j = await fetchRepoPhb(file);
  let loaded;
  try {
    loaded = phbToPreset(j);
  } catch (err) {
    return notice(`${file} no se carga: ${errorMessage(err)}.`, true); // a model the HB80 does not have
  }
  const { preset, warnings } = loaded;
  if (replace) {
    ensurePlan()[to - 1] = { file, preset };
    afterPlanChange();
  } else insertEntry({ file, preset }, to);
  if (warnings.length) notice(`${file}: ${warnings.join('; ')}.`, true);
}

// A reorder made on another list (the factory one, say) no longer applies
export function discardPlan() {
  if (!plan) return;
  plan = null;
  afterPlanChange();
}

function afterPlanChange() {
  if (!planChanges().length) plan = null;
  // if the order changes after the first click on «Aplicar», the list shown no longer applies: confirm again
  if (planArmed) {
    setPlanArmed(false);
    notice('');
  }
  renderDeviceList();
  renderPlanBar();
}

// The bar of pending changes is in the «Mandos» list and in the «Presets» grid: both are updated
export function renderPlanBar() {
  const n = planChanges().length;
  const ok = state.device && state.formatOk;
  for (const bar of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.pending-moves'))) {
    bar.hidden = !n;
    bar.style.removeProperty('display'); // some browser extensions hide it on page load
    must(bar.querySelector('.pending-count')).textContent = `${n} ${n === 1 ? 'hueco cambia' : 'huecos cambian'}`;
    const btn = must(/** @type {HTMLButtonElement | null} */ (bar.querySelector('.plan-apply')));
    btn.disabled = !ok;
    btn.title = ok ? '' : 'Conecta la pedalera para grabar';
  }
}
/** @type {() => NodeListOf<HTMLButtonElement>} */
const applyButtons = () => document.querySelectorAll('.plan-apply');

/** @param {boolean} armed */
function setPlanArmed(armed) {
  planArmed = armed;
  clearTimeout(planArmTimer);
  applyButtons().forEach(b => {
    b.textContent = armed ? `Confirmar: grabar ${planChanges().length}` : 'Aplicar';
  });
}

function onPlanApply() {
  // first click shows what changes and arms; second one writes
  if (!planArmed) {
    setPlanArmed(true);
    confirmNotice(
      `Reordenar: grabar ${count(planChanges().length, 'hueco')}.`,
      planChanges().map(([s, e]) => [s, state.presets[s]?.name, must(entryPreset(e)).name, planDetail(e)]),
    );
    planArmTimer = setTimeout(() => {
      setPlanArmed(false);
      notice('');
    }, CONFIRM_MS);
    return;
  }
  setPlanArmed(false);
  applyPlan();
}

async function applyPlan() {
  const pending = must(plan); // «Aplicar» shows only with a pending plan
  const targets = reorder.planRecords(pending, state.presets);
  const favsAfter = reorder.favouritesAfter(pending, state.presets, isFav);
  plan = null;
  renderPlanBar();
  if (await links.writeAndVerify(targets, 'Reordenar')) {
    favs = favsAfter;
    saveFavs();
    renderDeviceList();
  }
}

// Trash: empties the slot. With no pending reorder, the first click asks for confirmation and the second one writes;
// with a pending reorder, it joins it and is written with «Aplicar».
/** @param {number} s @param {Preset} p */
function trashButton(s, p) {
  const trash = Object.assign(el('button', 'trash'), { type: 'button' });
  trash.innerHTML =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg>';
  trash.setAttribute('aria-label', `Vaciar ${slotLabel(s)}`);
  setTip(
    trash,
    'Vacía este hueco: todos los bloques apagados y nombre «Empty», como el «Clear preset» del editor oficial. Pide confirmación con un segundo clic. Si hay un reordenado pendiente, se graba junto a él con «Aplicar».',
  );
  trash.disabled = !(state.device && state.formatOk);
  trash.addEventListener('click', async () => {
    if (plan) {
      plan[s - 1] = { empty: true, preset: structuredClone(EMPTY_PRESET) };
      return afterPlanChange();
    }
    if (!trash.dataset.armed) {
      trash.dataset.armed = '1';
      trash.classList.add('armed');
      trash.textContent = '¿Vaciar?';
      confirmNotice('Se va a vaciar 1 preset de la pedalera.', [[s, p.name, 'Empty', 'todos los bloques apagados']]);
      setTimeout(() => {
        if (trash.isConnected && trash.dataset.armed) {
          renderDeviceList();
          notice('');
        }
      }, CONFIRM_MS);
      return;
    }
    if (
      (await links.writeAndVerify([[s, encodeRecord(EMPTY_PRESET, s)]], `Vaciar ${slotLabel(s)}`)) &&
      favs[s] != null
    ) {
      delete favs[s];
      saveFavs();
      renderDeviceList();
    }
  });
  return trash;
}

// ---------- Drag and drop ----------
// Dropped on the container, not on each slot, so that the gap between two slots counts too. Edge (first or last
// quarter, across in the grid and down in the list) or the gap next to it = insert; centre = replace.
/** @typedef {{ li: HTMLLIElement, slot: number, zone: Zone }} DropTarget */
/** @param {DragEvent} ev @param {HTMLUListElement} ul @returns {DropTarget | null} */
function dropTarget(ev, ul) {
  const vertical = ul.id === 'device-list';
  /** @type {{ li: HTMLLIElement, r: DOMRect, d: number } | null} */
  let best = null;
  for (const li of slotItems(ul)) {
    const r = li.getBoundingClientRect();
    const dx = Math.max(r.left - ev.clientX, 0, ev.clientX - r.right),
      dy = Math.max(r.top - ev.clientY, 0, ev.clientY - r.bottom);
    const [across, along] = vertical ? [dx, dy] : [dy, dx];
    if (across === 0 && (!best || along < best.d)) best = { li, r, d: along };
  }
  if (!best || best.d > 12) return null; // between two rows of the grid or far from any slot: nothing
  const f = vertical ? (ev.clientY - best.r.top) / best.r.height : (ev.clientX - best.r.left) / best.r.width;
  return {
    li: best.li,
    slot: Number(best.li.dataset.slot),
    zone: f < 0.25 ? 'before' : f > 0.75 ? 'after' : 'replace',
  };
}
/** The slots of a list or the grid, without its «empty» line. @param {HTMLUListElement} ul */
const slotItems = ul => /** @type {NodeListOf<HTMLLIElement>} */ (ul.querySelectorAll(':scope > li[data-slot]'));

/** @type {DropTarget | null} */
let dropAt = null; // being pointed at
/** @param {DropTarget | null} t */
function setDropAt(t) {
  if (dropAt?.li === t?.li && dropAt?.zone === t?.zone) return;
  dropAt?.li.classList.remove('drop-before', 'drop-after', 'drop-replace');
  dropAt = t;
  t?.li.classList.add(`drop-${t.zone}`);
}

/** @param {DataTransfer} dt @param {number} s @param {Zone} zone */
function dropOnSlot(dt, s, zone) {
  const from = +dt.getData('text/x-dnafx-slot'),
    file = dt.getData('text/x-dnafx-file');
  if (from) zone === 'replace' ? copyPreset(from, s) : movePreset(from, reorder.moveTarget(from, s, zone));
  else if (file) placeRepoPreset(file, reorder.insertTarget(s, zone), zone === 'replace');
}

/** @param {HTMLUListElement} ul */
function initDragAndDrop(ul) {
  ul.addEventListener('dragover', ev => {
    const dt = must(ev.dataTransfer); // always set on a drag event
    if (!state.device || !dt.types.some(t => t.startsWith('text/x-dnafx'))) return;
    const t = dropTarget(ev, ul);
    setDropAt(t);
    if (!t) return;
    ev.preventDefault();
    dt.dropEffect = t.zone === 'replace' ? 'copy' : 'move';
    t.li.dataset.dropLabel = dt.types.includes('text/x-dnafx-slot') ? 'Sustituir por una copia' : 'Sustituir';
  });
  ul.addEventListener('dragleave', ev => {
    // only when leaving the container, not when going from one slot to another
    const r = ul.getBoundingClientRect();
    if (ev.clientX <= r.left || ev.clientX >= r.right || ev.clientY <= r.top || ev.clientY >= r.bottom) setDropAt(null);
  });
  ul.addEventListener('drop', ev => {
    const t = dropTarget(ev, ul);
    setDropAt(null);
    if (!t) return;
    ev.preventDefault();
    dropOnSlot(must(ev.dataTransfer), t.slot, t.zone);
  });
}

/** @type {Record<string, number | 'up' | 'down'>} */
const GRID_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 'up', ArrowDown: 'down' };
/** In «Presets» the arrow keys change the preset, as on the grid (↑/↓ one row); Alt+arrows moves it to another slot. @param {KeyboardEvent} ev */
function onGridArrow(ev) {
  const dir = GRID_STEPS[ev.key];
  if (!dir || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || $('panel-grid').hidden) return;
  if (closest(ev.target, 'input, select, textarea, [role=tab], [role=menu]')) return;
  const grid = $('preset-grid'),
    cards = [...slotItems(grid)];
  const here =
    closest(ev.target, '#preset-grid > li') ?? grid.querySelector('button[aria-current=true]')?.closest('li');
  const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const i = cards.indexOf(/** @type {HTMLLIElement} */ (here)); // -1 when it is none of them
  const to = i < 0 ? 0 : i + (dir === 'up' ? -cols : dir === 'down' ? cols : dir);
  if (!cards[to]) return;
  ev.preventDefault();
  const slot = Number(cards[to].dataset.slot),
    e = planEntry(slot);
  if (e.preset)
    must(cards[to].querySelector('button')).click(); // brought from the repo or emptied: loaded without touching the pedal
  else selectPreset(e.id, false, 120);
  const b = find(grid, `[data-slot="${slot}"] > button`);
  focusQuietly(b);
  b?.scrollIntoView({ block: 'nearest' });
}

/** @param {PresetsLinks} presetsLinks */
export function initPresets(presetsLinks) {
  links = presetsLinks;
  favs = load(FAV_KEY, {});
  loadGridView();
  $('filter').addEventListener('input', renderDeviceList);
  $('grid-filter').addEventListener('input', renderDeviceList);
  for (const [mode, { label, tip }] of Object.entries(GRID_MODES)) {
    const b = Object.assign(el('button', '', label), { type: 'button' });
    b.dataset.mode = mode;
    setTip(b, tip);
    b.addEventListener('click', () => setGridMode(mode));
    $('grid-modes').append(b);
  }
  const hide = $('grid-hide');
  hide.checked = gridView.hide;
  hide.addEventListener('change', () => {
    gridView.hide = hide.checked;
    saveGridView();
    renderDeviceList();
  });
  $('grid-clear').addEventListener('click', () => {
    gridView.filters = {};
    $('grid-filter').value = '';
    saveGridView();
    renderDeviceList();
  });
  setTip($('grid-clear'), 'Quita el texto de búsqueda y los filtros de todos los modos.');
  applyButtons().forEach(b => {
    b.addEventListener('click', onPlanApply);
    setTip(
      b,
      'Graba en la pedalera solo los huecos que cambian y espera la confirmación de la pedalera en cada uno. Pide confirmación con un segundo clic.',
    );
  });
  /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('.plan-discard')).forEach(b => {
    b.addEventListener('click', discardPlan);
    setTip(b, 'Deshace todos los cambios de orden pendientes. No toca la pedalera.');
  });
  [$('preset-grid'), $('device-list')].forEach(initDragAndDrop);
  document.addEventListener('dragend', () => setDropAt(null));
  document.addEventListener('keydown', onGridArrow);
}
