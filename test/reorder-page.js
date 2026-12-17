// The page of the reorder tests (reorder*.test.js): connected to the pedal, with P008 empty and two problematic .phb
// in the repo, and the helpers that drag, drop and read the lists and the bars of pending changes.
import { openPage, factoryRecords, fakeServer, one, all } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';
import { decodeRecord, encodeRecord, EMPTY_PRESET } from '../src/js/codec.js';
import { $ } from '../src/js/ui.js';

export const records = factoryRecords();
records[8] = encodeRecord(EMPTY_PRESET, 8);
const raro = {
  fileInfo: { device: 'HB100', preset_name: 'Raro' },
  Exp: {},
  effectModule: Object.fromEntries(
    ['FX/COMP', 'DS/OD', 'AMP', 'CAB', 'NS GATE', 'EQ', 'MOD', 'DELAY', 'REVERB'].map(m => [m, { TYPE: 0, SWITCH: 0 }]),
  ),
};
const imposible = structuredClone(raro);
imposible.effectModule.AMP.TYPE = 70;
/** The page connected to the pedal (on P001, with P008 empty), with its presets read. */
export const openConnected = async () => {
  const pedal = new FakePedal({ records, current: 1 });
  const hid = new FakeHid({ pedal });
  const page = {
    ...(await openPage({
      hid,
      server: fakeServer({
        files: { 'presets/Raro.phb': JSON.stringify(raro), 'presets/Imposible.phb': JSON.stringify(imposible) },
      }),
    })),
    pedal,
    hid,
  };
  await page.connect();
  return page;
};
/** @typedef {Awaited<ReturnType<typeof openConnected>>} Page */
/** @typedef {'device-list' | 'preset-grid'} ListId */

/** @param {number} id */
export const name = id => decodeRecord(records[id]).name.trim();
/** The button of a slot in a list. @param {Page} page @param {ListId} listId @param {number} slot */
export const button = (page, listId, slot) => one(page.item(listId, slot), 'button');
/** @param {Page} page @param {ListId} listId @param {number} slot */
export const shown = (page, listId, slot) => button(page, listId, slot).querySelectorAll('span')[1].textContent.trim();
/** @param {Page} page @param {ListId} listId @param {number} slot */
export const tag = (page, listId, slot) => page.item(listId, slot).querySelector('.tag')?.textContent;
/** The trash of a slot in the list. @param {Page} page @param {number} slot */
export const trash = (page, slot) => one(page.item('device-list', slot), 'button', '.trash');
/** A star on a grid card clicked in «Presets», and back to «Mandos». @param {Page} page @param {number} slot */
export const star = (page, slot) => {
  $('tab-grid').click();
  one(page.item('preset-grid', slot), 'button', '.fav').click();
  $('tab-editor').click();
};
/** The bars of pending changes: [hidden, what they say]. */
export const pending = () =>
  all(document, 'div', '.pending-moves').map(
    b => /** @type {[boolean, string]} */ ([b.hidden, one(b, 'span', '.pending-count').textContent]),
  );
export const apply = () => one(document, 'button', '.plan-apply');

// The list is vertical (rows of 20 px), the grid one row of cards 100 px wide: getBoundingClientRect of each slot.
export function layout() {
  for (const li of all($('device-list'), 'li', ':scope > li')) {
    const k = Number(li.dataset.slot) - 1;
    li.getBoundingClientRect = () => new window.DOMRect(0, 20 * k, 200, 20);
  }
  for (const li of all($('preset-grid'), 'li', ':scope > li')) {
    const k = Number(li.dataset.slot) - 1;
    li.getBoundingClientRect = () => new window.DOMRect(100 * k, 0, 96, 50);
  }
  for (const ul of [$('device-list'), $('preset-grid')]) {
    ul.getBoundingClientRect = () => new window.DOMRect(0, 0, 20000, 4000);
  }
}
/** A DataTransfer that holds these data. @param {Record<string, string>} data */
export const transfer = data => ({
  data: { ...data },
  types: Object.keys(data),
  dropEffect: 'none',
  effectAllowed: 'all',
  /** @param {string} t */
  getData(t) {
    return this.data[t] ?? '';
  },
  /** @param {string} t @param {string} v */
  setData(t, v) {
    this.data[t] = v;
    this.types = Object.keys(this.data);
  },
});
/** @param {string} type @param {ReturnType<typeof transfer>} dataTransfer @param {number} clientX @param {number} clientY */
export const dragEvent = (type, dataTransfer, clientX, clientY) =>
  Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), { dataTransfer, clientX, clientY });
/** A point of slot s: f = fraction along it (0 = start, 1 = end). @param {ListId} listId @param {number} s @param {number} f */
const at = (listId, s, f) => (listId === 'device-list' ? [100, 20 * (s - 1) + 20 * f] : [100 * (s - 1) + 96 * f, 25]);
/** In the tab of the list. @param {Page} page @param {ListId} listId @param {Record<string, string>} data @param {number} s @param {number} f */
export async function drag(page, listId, data, s, f) {
  $(listId === 'device-list' ? 'tab-editor' : 'tab-grid').click();
  layout();
  const dt = transfer(data);
  const [x, y] = at(listId, s, f);
  const over = dragEvent('dragover', dt, x, y);
  $(listId).dispatchEvent(over);
  const label = page.item(listId, s).dataset.dropLabel;
  const drop = dragEvent('drop', dt, x, y);
  $(listId).dispatchEvent(drop);
  await page.flush();
  return { over, label };
}
/**
 * A pending reorder of more than 12 slots: P005 moved to P003, P012 a copy of P010, EXP GAIN.phb inserted at P007 and
 * dropped on P020 and on P150 (which pushes the rest up to P200), and P040 emptied.
 * @param {Page} page
 */
export async function planSome(page) {
  await drag(page, 'device-list', { 'text/x-dnafx-slot': '5' }, 2, 0.9);
  await drag(page, 'preset-grid', { 'text/x-dnafx-slot': '10' }, 12, 0.5);
  await drag(page, 'device-list', { 'text/x-dnafx-file': 'EXP GAIN.phb' }, 6, 0.95);
  await drag(page, 'device-list', { 'text/x-dnafx-file': 'EXP GAIN.phb' }, 20, 0.5);
  await drag(page, 'device-list', { 'text/x-dnafx-file': 'EXP GAIN.phb' }, 150, 0.05);
  trash(page, 40).click();
  await page.flush();
}
