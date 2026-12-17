// The page loads with the pedal plugged in and already allowed in this browser: it reconnects on its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, factoryRecords, one } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';

/** The page once it has reconnected on its own: the read ends 1.5 s after the last record. */
const openReconnected = async () => {
  const pedal = new FakePedal({ records: factoryRecords(), current: 3 });
  const page = await openPage({ hid: new FakeHid({ pedal, granted: true }) });
  await page.advance(1500);
  return page;
};

test('it reconnects without «Conectar» and reads the presets', async () => {
  const page = await openReconnected();
  assert.equal(page.$('status').textContent, 'Conectada · HB80 V1.0.0');
  assert.equal(page.$('display').textContent, 'P003');
  assert.equal(page.notice(), '200/200 presets leídos.');
});

test('the factory view was replaced by the presets read', async () => {
  const page = await openReconnected();
  page.$('tab-grid').click();
  assert.equal(one(page.item('preset-grid', 1), 'button', '.fav').hidden, false);
});
