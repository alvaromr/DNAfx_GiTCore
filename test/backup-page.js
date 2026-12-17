// The page of the backup tests (backup*.test.js): connected to the pedal, and the helpers that write a backup and
// choose a file in a file input.
import { openPage, factoryRecords } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';
import { makeBackup, decodeRecord, encodeRecord, EMPTY_PRESET } from '../src/js/codec.js';
/** @import { ReadPreset } from '../src/js/codec.js' */

export const records = factoryRecords();
/** The page connected to the pedal, with its presets read. @param {(Uint8Array | undefined)[]} [pedalRecords] */
export const openConnected = async (pedalRecords = records) => {
  const pedal = new FakePedal({ records: pedalRecords });
  const hid = new FakeHid({ pedal });
  const page = { ...(await openPage({ hid })), pedal, hid };
  await page.connect();
  return page;
};
/** @typedef {Awaited<ReturnType<typeof openConnected>>} Page */

/** The text of a backup of these records. @param {(Uint8Array | undefined)[]} recs */
export const backupOf = recs =>
  JSON.stringify(
    makeBackup(
      recs
        .filter(r => r !== undefined)
        .map(r => /** @type {ReadPreset} */ (Object.assign(decodeRecord(r), { raw: r }))),
    ),
  );
/**
 * The file chosen in a file input, or none (text null).
 * @param {Page} page @param {'file' | 'restore-file'} inputId @param {string} name @param {string | null} text
 */
export const choose = async (page, inputId, name, text) => {
  const input = page.$(inputId);
  Object.defineProperty(input, 'files', { value: text == null ? [] : [new File([text], name)], configurable: true });
  input.dispatchEvent(new window.Event('change'));
  await page.flush();
};
/** The pedal changes to a slot with its own knob, and the desk follows it. @param {Page} page @param {number} slot */
export const changeOnPedal = async (page, slot) => {
  page.pedal.report(0x16, [slot]);
  await page.flush();
};

/** The factory records with P005 emptied and P006 renamed «Nuevo». */
export const changed = records.map(r => r && Uint8Array.from(r));
changed[5] = encodeRecord(EMPTY_PRESET, 5);
changed[6] = encodeRecord({ ...decodeRecord(records[6]), name: 'Nuevo' }, 6);
