// A browser without WebHID (Safari, Firefox): the page still shows the factory presets, and «Conectar» says why it
// cannot connect.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.js';

test('Conectar says the browser has no WebHID', async () => {
  const page = await openPage({ hid: null });
  await page.click(page.$('btn-connect'));
  assert.equal(page.notice(), 'Este navegador no tiene WebHID: usa Chrome o Edge.');
  assert.equal(page.isWarn(), true);
});

test('the factory presets are still shown', async () => {
  const page = await openPage({ hid: null });
  assert.equal(page.$('status').textContent, 'Desconectada · viendo los de fábrica');
});
