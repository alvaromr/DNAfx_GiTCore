// The page of the preset list and grid tests (presets*.test.js): connected to the pedal, with P002 empty.
import { openPage, factoryRecords } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';
import { encodeRecord, EMPTY_PRESET } from '../src/js/codec.js';
import { $ } from '../src/js/ui.js';

export const records = factoryRecords();
records[2] = encodeRecord(EMPTY_PRESET, 2);
/** The page connected to the pedal (on P001), with its presets read. */
export const openConnected = async () => {
  const pedal = new FakePedal({ records, current: 1 });
  const page = { ...(await openPage({ hid: new FakeHid({ pedal }) })), pedal };
  await page.connect();
  return page;
};
/** @typedef {Awaited<ReturnType<typeof openConnected>>} Page */
/** The same page with «Presets» shown, as a grid of 4 columns. */
export const openGrid = async () => {
  const page = await openConnected();
  $('tab-grid').click();
  $('preset-grid').style.gridTemplateColumns = '1fr 1fr 1fr 1fr';
  return page;
};
/** @param {Page} page @param {number} slot */
export const card = (page, slot) => page.item('preset-grid', slot);
