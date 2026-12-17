// «Comparar» tab: the «Mandos» desk, read only, with two presets A and B at once. What matches: one control or one
// text, in grey. What differs: on the same fader, a thumb for A (blue) and another for B (pink), and in the texts one
// of each. The help texts are the desk's (HELP). A block that is off in both is dimmed, but its differences count.
// Sources: «cur» (the preset being edited), «saved» (what is stored in its slot), «p:N» (slot N of the pedal),
// «f:file» (repo). By default A = saved and B = edited: it shows what you changed.
import { state } from './state.js';
import { CAT, MODS, EXP_KEYS, paramSet, displayValue } from './catalog.js';
import { phbToPreset } from './codec.js';
import { HELP, helpFor } from './help.js';
import { repoFiles, fetchRepoPhb } from './repo.js';
import { $, el, slotLabel, notice, withTip, must } from './ui.js';
import { moduleUnits, modelLabel, EXP_HELP, EXP_LABELS, expText, EXP_NOTE, expVisible, savedPreset } from './editor.js';
/** @import { Preset } from './codec.js' */
/** @import { Module, ExpKey } from './catalog.js' */

/** @type {Record<string, Preset>} */
const repoCache = {};
let renderToken = 0;

function fillCompareSelects() {
  const id = state.current.id,
    saved = savedPreset();
  for (const select of [$('cmp-a'), $('cmp-b')]) {
    const keep = select.value;
    select.replaceChildren();
    /** @param {string} label */
    const group = label => select.appendChild(Object.assign(el('optgroup'), { label }));
    const now = group('Ahora');
    now.append(
      new Option(
        `Lo que editas${id != null ? ` en ${slotLabel(id)}` : ''}: ${state.current.name.trim() || 'sin nombre'}`,
        'cur',
      ),
    );
    if (saved) now.append(new Option(`Guardado en ${slotLabel(id)}: ${saved.name.trim()}`, 'saved'));
    const pedal = group('Pedalera');
    for (const [s, p] of state.presets.entries()) {
      if (p) pedal.append(new Option(`${slotLabel(s)} · ${p.name.trim()}`, `p:${s}`));
    }
    const repo = group('Repo (.phb)');
    repo.append(...repoFiles.map(f => new Option(f.replace(/\.phb$/, ''), `f:${f}`)));
    select.value = keep;
    if (select.selectedIndex < 0) select.value = select.id === 'cmp-a' && saved ? 'saved' : 'cur';
  }
}

/** @param {string} v @returns {Promise<Preset | undefined>} */
async function compareSource(v) {
  if (v === 'cur') return state.current;
  if (v === 'saved') return savedPreset();
  if (v.startsWith('p:')) return state.presets[+v.slice(2)];
  const f = v.slice(2);
  try {
    repoCache[f] ??= phbToPreset(await fetchRepoPhb(f)).preset;
  } catch (err) {
    // the server failed, or the file is not a .phb the HB80 can load: the summary says so, the cause goes to the console
    console.error(`Could not load ${f}:`, err);
    return undefined;
  }
  return repoCache[f];
}

/**
 * One text if they match, one for A and another for B if not (with «A · » and «B · » in front, unless prefix = false)
 * @param {string | number} va @param {string | number} vb @param {string} [tipA] @param {string} [tipB]
 */
const cmpTexts = (va, vb, tipA, tipB, prefix = true) =>
  String(va) === String(vb)
    ? [withTip(el('div', 'cmp-text same', va), tipA)]
    : [
        withTip(el('div', 'cmp-text a', `${prefix ? 'A · ' : ''}${va}`), tipA),
        withTip(el('div', 'cmp-text b', `${prefix ? 'B · ' : ''}${vb}`), tipB),
      ];

/**
 * Read-only fader: the values on top and one thumb per different value, on the same rail
 * @param {string} label @param {string | number} va @param {string | number} vb @param {number} lo @param {number} hi
 */
function cmpFader(label, va, vb, lo, hi) {
  const same = String(va) === String(vb);
  const f = el('div', `fader${lo < 0 ? ' bipolar' : ''}`);
  const values = el('output', 'cmp-vals');
  const rail = el('div', 'rail');
  /** @type {[side: string, value: string | number][]} */
  const sides = same
    ? [['', va]]
    : [
        ['a', va],
        ['b', vb],
      ];
  for (const [side, value] of sides) {
    values.append(el('span', side, value));
    const range = Object.assign(el('input', side), {
      type: 'range',
      min: lo,
      max: hi,
      step: 1,
      tabIndex: -1,
      disabled: true,
    });
    range.value = String(typeof value === 'number' ? value : lo);
    range.style.visibility = typeof value === 'number' ? '' : 'hidden'; // that control does not exist in that model
    range.setAttribute('aria-label', `${label} ${side ? side.toUpperCase() : 'A y B'}: ${value}`);
    rail.append(range);
  }
  f.append(values, rail, el('label', '', label));
  return f;
}

// Card of a block, laid out as in «Mandos» (same width, model, model help, selects and faders), and its number of
// differences. A block that is off in both is dimmed, as on the desk, but its differences count: they would be
// heard when it is switched on.
/** @param {string} mod @param {Module} ma @param {Module} mb @returns {[card: HTMLElement, differences: number]} */
function compareModule(mod, ma, mb) {
  const card = el('section', `module cmp-module${ma.on || mb.on ? '' : ' off'}`);
  card.setAttribute('aria-label', mod);
  card.style.setProperty('--n', String(moduleUnits(mod)));
  const header = el('header');
  /** @param {number} on @param {'same' | 'a' | 'b'} side */
  const led = (on, side) => {
    const l = el('span', `led ${side}`);
    l.setAttribute('role', 'img');
    l.setAttribute('aria-pressed', String(!!on));
    l.setAttribute('aria-label', `${side === 'same' ? '' : `${side.toUpperCase()} `}${on ? 'encendido' : 'apagado'}`);
    return withTip(l, `${side === 'same' ? 'A y B' : side.toUpperCase()}: bloque ${on ? 'encendido' : 'apagado'}.`);
  };
  header.append(
    ...(ma.on === mb.on ? [led(ma.on, 'same')] : [led(ma.on, 'a'), led(mb.on, 'b')]),
    withTip(el('h3', '', mod), HELP.modules[mod]),
  );
  card.append(header);
  let n = ma.on === mb.on ? 0 : 1;
  const [na, nb] = [CAT[mod].models[ma.type], CAT[mod].models[mb.type]];
  if (ma.type !== mb.type) n++;
  // the model where the select is (A and B side by side if they differ) and, below, the gear it models
  const models = el('div', 'cmp-models');
  // without «A · »: the colour and the side (A on the left, B on the right) already say it, as on the faders
  models.append(
    ...cmpTexts(
      modelLabel(mod, ma.type),
      modelLabel(mod, mb.type),
      HELP.models[mod][ma.type],
      HELP.models[mod][mb.type],
      false,
    ),
  );
  const info = el('p', 'model-info');
  if (ma.type === mb.type) info.textContent = HELP.models[mod][ma.type] ?? '';
  else
    info.append(
      el('span', 'a', `A: ${HELP.models[mod][ma.type] ?? ''}`),
      el('span', 'b', `B: ${HELP.models[mod][mb.type] ?? ''}`),
    );
  card.append(models, info);
  const sa = paramSet(mod, ma.type),
    sb = paramSet(mod, mb.type);
  const choices = el('div', 'choices'),
    faders = el('div', 'faders');
  for (const label of new Set([...sa, ...sb].map(p => p[0]))) {
    const pa = sa.find(p => p[0] === label),
      pb = sb.find(p => p[0] === label),
      [, , lo, hi, extra] = must(pa ?? pb); // the label comes from one of the two
    const va = pa ? displayValue(ma, pa) : '—',
      vb = pb ? displayValue(mb, pb) : '—',
      same = String(va) === String(vb);
    if (!same) n++;
    const tip = helpFor(mod, na, label) || helpFor(mod, nb, label);
    if (Array.isArray(extra)) {
      const c = el('div', 'choice');
      c.append(el('label', '', label), ...cmpTexts(va, vb));
      choices.append(withTip(c, tip));
      continue;
    }
    const delta =
      typeof va === 'number' && typeof vb === 'number' && va !== vb
        ? ` (B ${vb > va ? '+' : '−'}${Math.abs(vb - va)})`
        : '';
    faders.append(withTip(cmpFader(label, va, vb, lo, hi), tip + delta));
  }
  const row = el('div', 'row');
  row.append(choices, faders);
  card.append(row);
  return [card, n];
}

/** Expression pedal settings, as in «Mandos». @param {Preset} a @param {Preset} b @returns {[card: HTMLElement, differences: number]} */
function compareExp(a, b) {
  const card = el('section', 'module cmp-module exp-module');
  card.setAttribute('aria-label', 'Pedal de expresión');
  const header = el('header');
  header.append(withTip(el('h3', '', 'PEDAL DE EXPRESIÓN'), EXP_NOTE));
  const choices = el('div', 'choices'),
    faders = el('div', 'faders');
  /** @type {ExpKey[]} */
  const order = ['FUN_SWITCH', 'MODULE_CTRL', 'PARA_CTRL', 'VOL_SWITCH', 'VOL_MIN', 'VOL_MAX']; // order of «Mandos»
  for (const k of order) {
    if (k.startsWith('VOL_') && !k.endsWith('SWITCH')) {
      faders.append(withTip(cmpFader(EXP_LABELS[k], a.exp[k], b.exp[k], 0, 100), EXP_HELP[k]));
      continue;
    }
    const c = el('div', 'choice');
    c.append(el('label', '', EXP_LABELS[k]), ...cmpTexts(expText(k, a.exp[k]), expText(k, b.exp[k])));
    choices.append(withTip(c, EXP_HELP[k]));
  }
  const row = el('div', 'row');
  row.append(choices, faders);
  card.append(header, el('p', 'model-info', EXP_NOTE), row);
  card.style.setProperty('--n', '4');
  return [card, EXP_KEYS.filter(k => a.exp[k] !== b.exp[k]).length];
}

export async function renderCompare() {
  fillCompareSelects();
  const token = ++renderToken; // if the choice changes while a .phb loads, the last one wins
  const [a, b] = await Promise.all([$('cmp-a').value, $('cmp-b').value].map(compareSource));
  if (token !== renderToken) return;
  if (!a || !b) {
    $('cmp-cards').replaceChildren();
    $('cmp-summary').textContent = state.presets.length
      ? 'No se pudo cargar uno de los dos.'
      : 'Conecta la pedalera o elige presets del repo.';
    return;
  }
  const only = $('cmp-only').checked;
  let diffs = 0,
    blocksWithDiffs = 0; // the name does not count: it shows in the selects
  const cards = [];
  for (const [card, n] of [
    ...MODS.map(([mod], i) => compareModule(mod, a.modules[i], b.modules[i])),
    ...(expVisible ? [compareExp(a, b)] : []),
  ]) {
    diffs += n;
    if (n) blocksWithDiffs++;
    card.classList.toggle('cmp-same', only && !n); // the same in both: it keeps its place, but dimmed
    cards.push(card);
  }
  $('cmp-cards').replaceChildren(...cards);
  $('cmp-summary').textContent = diffs
    ? `${diffs} ${diffs === 1 ? 'diferencia' : 'diferencias'} en ${blocksWithDiffs} ${blocksWithDiffs === 1 ? 'bloque' : 'bloques'}.`
    : 'Son iguales: no hay ninguna diferencia.';
}

/** Chooses A or B from outside the tab (context menu). @param {'a' | 'b'} side @param {string} value */
export function setCompare(side, value) {
  fillCompareSelects(); // so that the options exist even if «Comparar» was never opened
  $(/** @type {'cmp-a' | 'cmp-b'} */ (`cmp-${side}`)).value = value;
  notice(
    `Comparar: A = ${$('cmp-a').selectedOptions[0]?.text} · B = ${$('cmp-b').selectedOptions[0]?.text}. Míralo en la pestaña «Comparar».`,
  );
}

export function initCompare() {
  for (const id of /** @type {const} */ (['cmp-a', 'cmp-b', 'cmp-only']))
    $(id).addEventListener('change', renderCompare);
  $('cmp-swap').addEventListener('click', () => {
    [$('cmp-a').value, $('cmp-b').value] = [$('cmp-b').value, $('cmp-a').value];
    renderCompare();
  });
}
