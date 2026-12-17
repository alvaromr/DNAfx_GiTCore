// Preset analysis for the preset grid: short summaries and the categories used to colour and filter the cards.
// Each category is [label shown to the user, colour], the colour a var() of a :root token of style.css. Pure
// functions: the tests import it from Node.
import { CAT, MODS } from './catalog.js';
import { hex, encodeRecord, recordName, EMPTY_PRESET } from './codec.js';
import { HELP } from './help.js';
/** @import { Preset } from './codec.js' */
/** @typedef {[name: string, color: string | null, text?: string]} Category colour null = from the palette */

export const GREY = 'var(--cat-grey)';

// «65 US TW · OBSESSIVE DIST»: amp and drive pedal, if they are on
/** @param {Preset} p */
export const presetSummary = p =>
  [2, 1]
    .filter(i => p.modules[i].on)
    .map(i => CAT[MODS[i][0]].models[p.modules[i].type] ?? '?')
    .join(' · ');
// models of every block that is on, in signal-chain order
/** @param {Preset} p */
export const presetModels = p =>
  MODS.flatMap(([mod], i) => (p.modules[i].on ? [CAT[mod].models[p.modules[i].type] ?? '?'] : []));

// Colours for categories without their own (the models of a block), assigned in legend order: very different
// colours, consecutive ones as far apart as possible, with no orange or cyan (--accent = selection, --move = moves).
// After 8 they repeat darker, then lighter.
const PALETTE = ['blue', 'green', 'rose', 'violet', 'lime', 'pink', 'white', 'brown'].map(c => `var(--cat-${c})`);
/** @param {number} k */
export const paletteColor = k => {
  const c = PALETTE[k % PALETTE.length],
    round = Math.floor(k / PALETTE.length) % 3;
  return round === 0 ? c : `color-mix(in srgb, ${c} 55%, ${round === 1 ? '#000' : '#fff'})`;
};

// Model of block i (colour assigned later from the palette), or «apagado» (off)
/** @param {number} i @param {Preset} p @returns {Category} */
export function blockCategory(i, p) {
  const m = p.modules[i];
  return m.on ? [CAT[MODS[i][0]].models[m.type] ?? '?', null] : ['apagado', GREY];
}

// Estimated gain. Amp: from the channel in its name (CL clean, OD/CR crunch, DS distortion; one level more with a
// high GAIN) or, without a channel, from its GAIN corrected by its character in HELP.models (clean amps take a lot
// of GAIN without breaking up: the factory «US Clean» has 71). DS/OD pedal, from its type in HELP.models: 0 boost,
// 1 overdrive (distortion with GAIN ≥ 70), 2 distortion or fuzz (crunch with GAIN < 30), 3 metal or high gain.
// An already driven amp plus a driving pedal: one level more.
/** @type {[name: string, color: string][]} */
export const GAIN_LEVELS = [
  ['Limpio', 'var(--cat-blue)'],
  ['Crunch', 'var(--cat-mint)'],
  ['Distorsión', 'var(--cat-coral)'],
  ['Alta ganancia', 'var(--cat-purple)'],
];
const DSOD_LEVEL = [1, 1, 0, 0, 1, 2, 2, 2, 3, 3, 2, 1, 1, 2, 1, 1, 3, 2, 2, 1];
/** @type {Record<string, number>} */
const AMP_GAIN_BIAS = {
  '65 US DX': -40,
  '65 US TW': -40,
  'US SONIC': -40,
  'JAZZ 120': -40,
  'HWT 103': -40,
  CARDEFF: -40,
  J900: 20,
};
/** @param {Preset} p @returns {Category} */
export function gainCategory(p) {
  const [, ds, amp] = p.modules;
  const model = CAT.AMP.models[amp.type] ?? '';
  if (amp.on && model.startsWith('ACOUSTIC')) return ['Acústico', 'var(--cat-sand)'];
  const g = amp.v[0] + (AMP_GAIN_BIAS[model] ?? 0);
  const ampLevel = !amp.on
    ? -1
    : / CL$/.test(model)
      ? 0
      : / (OD\d?|CR)$/.test(model)
        ? 1 + Number(g >= 70)
        : / DS$/.test(model)
          ? 2 + Number(g >= 60)
          : g < 35
            ? 0
            : g < 70
              ? 1
              : 2;
  const tier = DSOD_LEVEL[ds.type] ?? 1,
    dsGain = ds.v[2];
  const pedal = !ds.on ? -1 : tier === 1 && dsGain >= 70 ? 2 : tier === 2 && dsGain < 30 ? 1 : tier;
  if (ampLevel < 0 && pedal < 0) return ['Sin ampli', GREY];
  return GAIN_LEVELS[Math.min(3, Math.max(ampLevel, pedal) + Number(ampLevel > 0 && pedal > 0))];
}

// Origin: the record without its slot byte (which changes when a preset moves) against the factory backup.
// factory = { bodies, names } from makeFactory(), or null if it could not be loaded.
/** @param {Preset} p */
export const recordBody = p => hex((p.raw ?? encodeRecord(p, 0)).slice(1));
export const EMPTY_BODY = recordBody(EMPTY_PRESET);
/** @typedef {{ bodies: Set<string>, names: Set<string> }} Factory */
/** @param {Uint8Array[]} records @returns {Factory} */
export const makeFactory = records => ({
  bodies: new Set(records.map(r => hex(r.slice(1)))),
  names: new Set(records.map(r => recordName(r).trim())),
});
/** @param {Preset} p @param {Factory | null} factory @returns {Category} */
export function originCategory(p, factory) {
  const body = recordBody(p);
  if (body === EMPTY_BODY) return ['Vacío', GREY];
  if (!factory) return ['Sin copia de fábrica', GREY];
  if (factory.bodies.has(body)) return ['De fábrica', 'var(--cat-slate)'];
  if (factory.names.has(p.name.trim())) return ['Fábrica retocado', 'var(--cat-blue)'];
  return ['Tuyo', 'var(--cat-mint)'];
}

// How much two presets sound alike, as a guitarist hears it: gain first, then the amp and the rest of the chain.
// Points (they add up to 100): gain 35 (next level 15) · amp 20 (same model; same brand 12) · amp mids 8 ·
// DS/OD pedal 10 (same type 6) · modulation 10 (same family 6) · delay 7 · reverb 5 · wah 5.
// Amp brand: the one in its HELP.models description (before «®»).
/** @param {number} type */
const ampBrand = type => HELP.models.AMP[type]?.match(/^([^®]+)®/)?.[1] ?? CAT.AMP.models[type];
// MOD families: phaser, flanger, volume (tremolo, stutter, slow gear), chorus (vibrato, rotary), pitch, filters
const MOD_FAMILY = [0, 0, 0, 1, 1, 2, 2, 3, 4, 4, 3, 3, 3, 5, 5, 5, 5, 2, 5];
/** @type {[name: string, min: number, color: string][]} */
export const SIMILAR_LEVELS = [
  ['Muy parecido', 80, 'var(--cat-green)'],
  ['Parecido', 65, 'var(--cat-blue)'],
  ['Algo parecido', 45, 'var(--cat-slate)'],
  ['Distinto', 0, GREY],
];
/** @param {Preset} a @param {Preset} b */
export function similarity(a, b) {
  /** @param {Preset} p */
  const gain = p => {
    const i = gainCategory(p)[0];
    const n = GAIN_LEVELS.findIndex(([name]) => name === i);
    return n < 0 ? i : n;
  };
  const [ga, gb] = [gain(a), gain(b)];
  /** @type {(i: number, same: number, near: (x: number, y: number) => number) => number} */
  const both = (i, same, near) => {
    // both off or same model = same; another model = near()
    const [ma, mb] = [a.modules[i], b.modules[i]];
    if (!ma.on && !mb.on) return same;
    if (ma.on !== mb.on) return 0;
    return ma.type === mb.type ? same : near(ma.type, mb.type);
  };
  /** @param {Preset} p */
  const wah = p => p.modules[0].on && p.modules[0].type < 6;
  return (
    (ga === gb ? 35 : typeof ga === 'number' && typeof gb === 'number' && Math.abs(ga - gb) === 1 ? 15 : 0) +
    both(2, 20, (x, y) => (ampBrand(x) === ampBrand(y) ? 12 : 0)) +
    (a.modules[2].on && b.modules[2].on
      ? 8 * Math.max(0, 1 - Math.abs(a.modules[2].v[2] - b.modules[2].v[2]) / 40)
      : 8) +
    both(1, 10, (x, y) => (DSOD_LEVEL[x] === DSOD_LEVEL[y] ? 6 : 0)) +
    both(6, 10, (x, y) => (MOD_FAMILY[x] === MOD_FAMILY[y] ? 6 : 0)) +
    both(7, 7, () => 5) +
    both(8, 5, () => 4) +
    (wah(a) === wah(b) ? 5 : 0)
  );
}
// [level, colour, score shown on the card]
/** @param {Preset} ref @param {Preset} p @returns {Category} */
export function similarCategory(ref, p) {
  const score = Math.round(similarity(ref, p));
  const [name, , color] = SIMILAR_LEVELS.filter(([, min]) => score >= min)[0]; // the first level it reaches
  return [name, color, `${score} %`];
}
