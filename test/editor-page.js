// The page of the «Mandos» tests (editor*.test.js): connected to the pedal, and the helpers that choose a preset and
// read and move the controls of the desk.
import assert from 'node:assert/strict';
import { openPage, factoryRecords, one, all } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';
import { $ } from '../src/js/ui.js';

export const records = factoryRecords();
/** The page connected to the pedal (on P001), with its presets read. */
export const openConnected = async () => {
  const pedal = new FakePedal({ records, current: 1 });
  const page = { ...(await openPage({ hid: new FakeHid({ pedal }) })), pedal };
  await page.connect();
  return page;
};
/** @typedef {Awaited<ReturnType<typeof openConnected>>} Page */
/** A preset of the list clicked. @param {Page} page @param {number} id */
export const select = async (page, id) => {
  one(page.item('device-list', id), 'button').click();
  await page.flush();
};
/** The same page with P012 chosen in the list: on the desk and on the pedal. */
export const openOn12 = async () => {
  const page = await openConnected();
  await select(page, 12);
  return page;
};

/** The card of a block on the desk (9 is the expression pedal). @param {number} i */
export const card = i => all($('chain'), 'section', ':scope > section')[i];
/** @param {number} i */
export const faders = i => all(card(i), 'div', '.faders .fader');
/** @param {number} i @param {string} label */
export const fader = (i, label) => {
  const f = faders(i).find(f => one(f, 'label').textContent === label);
  assert.ok(f, `the card ${i} has no ${label}`);
  return f;
};
/** @param {number} i @param {string} label */
export const numberOf = (i, label) => one(fader(i, label), 'input', 'input[type=number]');
/** @param {number} i @param {string} label */
export const rangeOf = (i, label) => one(fader(i, label), 'input', 'input[type=range]');
export const gain = () => numberOf(2, 'GAIN').value;
/** The selects of the expression pedal block: function, block, parameter and volume. */
export const expSelects = () => all(card(9), 'select', '.choices select');
/** The AMP GAIN slider moved, and the editing paused (one undo step). @param {Page} page @param {number} value */
export const moveGain = async (page, value) => {
  page.input(rangeOf(2, 'GAIN'), value);
  await page.advance(400);
};
/** The last frame sent to the pedal with a command. @param {Page} page @param {number} cmd */
export const lastSent = (page, cmd) => page.pedal.sent(cmd).at(-1) ?? [];
