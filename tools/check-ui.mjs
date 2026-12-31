import { readFileSync } from 'node:fs';
// Optional developer test for the generated, local-only HTML.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { cases } from '../src/fixtures.mjs';
const load = createRequire(import.meta.url);
const p = load(load.resolve('puppeteer-core', { paths: [process.cwd(), process.cwd() + '/../cloud'] }));
const b = await p.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--disable-background-networking'],
});
try {
  const tab = await b.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(String(e)));
  tab.on('request', (r) => {
    if (!r.url().startsWith('file:')) errors.push('external request');
  });
  await tab.setViewport({ width: 390, height: 850 });
  await tab.setContent(readFileSync(new URL('../Lab-PKI-v3.html', import.meta.url), 'utf8'));
  assert.deepEqual(errors, []);
  const txt = (sel) => tab.$eval(sel, (e) => e.textContent);
  await tab.screenshot({ path: '/tmp/v3-ui.png' });
  for (const [i, [, , expected]] of cases.entries()) {
    await tab.select('#scenario', String(i));
    assert.equal(await txt('#status'), expected);
  }
  await tab.select('#scenario', '0');
  await tab.select('#mode', 'ASSIST');
  assert.equal(await txt('#action'), 'Minta izin pemilik');
  await tab.select('#mode', 'AUTO');
  assert.equal(await txt('#action'), 'Periksa mandat');
  await tab.click('#domain');
  assert.equal(await txt('#status'), 'BLOCK');
  await tab.click('#reset');
  assert.equal(await txt('#status'), 'ELIGIBLE');
  assert.equal(await txt('#a1state'), 'REVIEW');
  await tab.click('#proof');
  await tab.select('#permit', 'ALLOW');
  assert.equal(await txt('#a1state'), 'READY_OFFLINE');
  await tab.click('#changed');
  assert.equal(await txt('#a1state'), 'REVIEW');
  await tab.select('#permit', 'DENY');
  assert.equal(await txt('#a1state'), 'BLOCK');
  await tab.click('#explore');
  assert.match(await txt('#priority'), /kanal B/);
  await tab.select('#signal', 'POST');
  assert.match(await txt('#response'), /Jangan kirim ulang/);
  assert.equal(await tab.$$eval('details', (a) => a.length), 11);
  await tab.evaluate(() => document.querySelectorAll('details').forEach((a) => (a.open = true)));
  for (const width of [320, 390, 1280]) {
    await tab.setViewport({ width, height: 840 });
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await tab.evaluate(() => window.scrollTo(0, 0));
  await tab.screenshot({ path: '/tmp/v3-web.png' });
  assert.deepEqual(errors, []);
  console.log(
    'HTML offline PASS | 10 cases + A1 | 11 chapters | 320,390,1280 px | mode, endpoint, reset, exploration, uncertain | no external request',
  );
} finally {
  await b.close();
}
