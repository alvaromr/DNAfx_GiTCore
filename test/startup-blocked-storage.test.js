// A browser that blocks site data (private mode): reading and saving the preferences throw. The page works with the
// defaults, and the first value it cannot save says that what is not saved lives until the page is reloaded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, factoryRecords, one } from './page.js';
import { FakePedal, FakeHid } from './fake-pedal.js';

const blocked = () => {
  throw new DOMException('The operation is insecure.', 'SecurityError');
};
const open = () =>
  openPage({
    hid: new FakeHid({ pedal: new FakePedal({ records: factoryRecords() }) }),
    localStorage: { getItem: blocked, setItem: blocked },
  });
const WARNING = 'Este navegador no deja guardar datos: los favoritos y las preferencias se perderán al recargar.';

test('the page starts with the defaults, and the USB log says why', async () => {
  const page = await open();
  const { $ } = page;
  $('tab-grid').click();
  assert.equal(one($('grid-modes'), 'button', '[aria-pressed=true]').textContent, 'Ganancia');
  assert.equal($('chain').children.length, 10);
  assert.ok(
    page
      .logLines()
      .some(l =>
        l.endsWith(
          '! no se pudo leer dnafx-favoritos de este navegador (The operation is insecure.): se usa el valor por defecto',
        ),
      ),
  );
});

test('the first value it cannot save (the read, on connecting) warns that it will be lost on reload', async () => {
  const page = await open();
  await page.connect();
  assert.equal(page.notice(), WARNING);
  assert.equal(page.isWarn(), true);
});

test('a favourite still works until the page is reloaded, and the warning is not repeated', async () => {
  const page = await open();
  await page.connect();
  (await page.module('ui.js')).notice('');
  page.$('tab-grid').click();
  await page.click(one(page.item('preset-grid', 4), 'button', '.fav'));
  assert.equal(one(page.item('preset-grid', 4), 'button', '.fav').textContent, '★');
  assert.equal(page.notice(), '');
  assert.ok(
    page
      .logLines()
      .at(-1)
      ?.endsWith('! no se pudo guardar dnafx-favoritos en este navegador (The operation is insecure.)'),
  );
});
