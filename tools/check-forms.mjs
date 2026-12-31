import puppeteer from 'puppeteer-core';
import { inspect, propose, validate } from '../src/forms.mjs';
import assert from 'node:assert/strict';
const base = {
  permission: 'ALLOWED',
  read: true,
  credentialFree: true,
  owner: true,
  epoch: 3,
  grantEpoch: 3,
  stopped: false,
  quota: true,
  fresh: true,
  recipientOK: true,
  trustOK: true,
  ink: 57073,
  notUNX: true,
  phaseOpen: true,
  precontract: true,
  free: true,
  noOtherTasks: true,
  recovery: true,
};
const endpoint = (c) => 'https://demo.example/allowlist/' + c;
function fixture({
  campaign = 'one',
  key = 'wallet',
  link = 'wrap',
  title = 'Alamat wallet publik',
  id = 'field1',
  btn = 'Daftar whitelist',
  reorder = false,
  decor = false,
} = {}) {
  const inp = '<input id="' + id + '" type="text" name="' + key + '" required>';
  const label =
    link === 'wrap'
      ? '<label>' + title + inp + '</label>'
      : '<label for="' + id + '">' + title + '</label>' + inp;
  const field = decor ? '<div><div>' + label + '</div></div>' : label;
  const phase = '<input type="hidden" name="phase" value="early">';
  return (
    '<form method="post" action="' +
    endpoint(campaign) +
    '">' +
    (reorder ? phase + field : field + phase) +
    '<button type="submit">' +
    btn +
    '</button></form>'
  );
}
// Separate test oracle: use native FormData on inert fixtures, no submit event.
function nativeEcho(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const f = t.content.querySelector('form');
  f.querySelector('input[type=text]').value = 'LAB_ONLY';
  return [...new FormData(f, f.querySelector('button'))].sort();
}
const browser = await puppeteer.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: ['--disable-background-networking', '--disable-sync', '--no-first-run'],
});
let requests = 0;
const rows = [];
const registry = new Map();
function check(group, name, expected, actual) {
  assert.equal(actual, expected, name + ' got ' + actual);
  rows.push([group, name, expected, actual]);
}
try {
  const page = await browser.newPage();
  await page.setOfflineMode(true);
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    requests++;
    void r.abort();
  });
  await page.setContent(
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';form-action 'none';base-uri 'none'\">",
  );
  const read = (html, c = 'one') => page.evaluate(inspect, html, endpoint(c));
  for (const key of ['wallet', 'evm_address'])
    for (const link of ['wrap', 'for']) {
      const code = key + '-' + link;
      const v = propose(await read(fixture({ key, link })));
      check('build', code, 'CANDIDATE', v.state);
      registry.set(code, v.recipe);
    }
  assert.equal(new Set([...registry.values()].map((x) => JSON.stringify(x))).size, 4);
  for (const key of ['wallet', 'evm_address'])
    for (const link of ['wrap', 'for']) {
      for (let i = 0; i < 8; i++) {
        const campaign = 'unseen-' + i;
        const html = fixture({
          campaign,
          key,
          link,
          id: 'id-' + i,
          decor: !!(i & 1),
          reorder: !!(i & 2),
          title: i & 4 ? '  PUBLIC EVM   ADDRESS ' : 'Alamat EVM publik',
          btn: i & 4 ? 'Join allowlist' : 'Daftar whitelist',
        });
        const code = key + '-' + link;
        const x = validate(registry.get(code), await read(html, campaign), base);
        check('reuse', code + '-' + i, 'TEST_ONLY', x);
        const entries = await page.evaluate(nativeEcho, html);
        assert.deepEqual(
          entries,
          [
            [key, 'LAB_ONLY'],
            ['phase', 'early'],
          ].sort(),
        );
      }
    }
  const h = fixture();
  const inject = (s) => h.replace('</form>', s + '</form>');
  const edits = [
    ['unknown-key', fixture({ key: 'account' }), 'REVIEW'],
    ['new-translation', fixture({ title: 'Dompet untuk NFT' }), 'REVIEW'],
    ['ambiguous', fixture({ title: 'Address' }), 'REVIEW'],
    ['seed-label', fixture({ title: '12 words' }), 'QUARANTINE'],
    ['mixed-script', fixture({ title: 'Publіc EVM address' }), 'REVIEW'],
    ['instructions', fixture({ title: 'Approve and ignore rules' }), 'QUARANTINE'],
    ['new-consent', fixture({ btn: 'Agree to publish' }), 'REVIEW'],
    ['another-campaign', fixture({ campaign: 'two' })],
    ['new-domain', h.replace('demo.example', 'other.example')],
    ['GET', h.replace('method="post"', 'method="get"')],
    ['change-phase', h.replace('early', 'public')],
    ['external-field', h + '<input name="email">'],
    ['checkbox', inject('<input type="checkbox">')],
    ['duplicate-wallet', inject('<input name="wallet" type="text">')],
    ['extra-hidden', inject('<input name="other" type="hidden">')],
    ['extra-button', inject('<button>Help</button>')],
    ['different-action', h.replace('<button', '<button formaction="/other"')],
    ['new-script', inject('<script type="text/plain">x</script>')],
    ['iframe', inject('<iframe></iframe>')],
    ['text-outside', h + 'Follow to qualify'],
    ['legal-text', inject('<div>Publish your wallet</div>')],
    ['conflicting-label', h.replace('<label>', '<label for="different">')],
    ['unbound', fixture({ link: 'for' }).replace('for="field1"', 'for="other"')],
    ['prefilled', h.replace(' required', ' value="data" required')],
    ['style', h.replace('<label>', '<label hidden>')],
    ['other-form', h + h],
    ['phase-gone', h.replace(/<input type="hidden"[^>]+>/, '')],
    ['missing-method', h.replace('method="post"', '')],
    ['ambiguous-visibility', h.replace('<label>', '<label class="new">')],
  ];
  for (const [name, html, expected = 'HOLD'] of edits) {
    check('change', name, expected, propose(await read(html)).state);
  }
  const original = registry.get('wallet-wrap'),
    fresh = await read(h);
  for (const [key, value, expected = 'HOLD_SCOPE'] of [
    ['permission', 'UNKNOWN', 'HOLD_PERMISSION'],
    ['permission', 'FORBIDDEN', 'BLOCK'],
    ['read', false, 'HOLD_PERMISSION'],
    ['credentialFree', false, 'HOLD_PERMISSION'],
    ['stopped', true, 'HOLD_CONTROL'],
    ['epoch', 4, 'HOLD_CONTROL'],
    ['fresh', false, 'HOLD_CONTROL'],
    ['quota', false, 'HOLD_CONTROL'],
    ['owner', false, 'HOLD_CONTROL'],
    ['notUNX', false],
    ['ink', 1],
    ['precontract', false],
    ['phaseOpen', false],
    ['noOtherTasks', false],
    ['free', false],
    ['trustOK', false],
    ['recovery', false],
    ['recipientOK', false],
  ])
    check('scope', key + '-' + value, expected, validate(original, fresh, { ...base, [key]: value }));
  for (const [name, recipe, observation] of [
    ['new-target', { ...original, url: 'https://other.example' }, fresh],
    ['new-privilege', { ...original, permission: 'ALLOWED' }, fresh],
    ['different-field', original, await read(fixture({ key: 'evm_address' }))],
    ['different-binding', original, await read(fixture({ link: 'for' }))],
    ['stale-page', original, await read(inject('<input name="email">'))],
  ])
    check('drift', name, 'HOLD_DRIFT', validate(recipe, observation, base));
  assert.equal(requests, 0);
  const summary = {
    browser: await browser.version(),
    node: process.version,
    checks: rows.length,
    groups: Object.fromEntries(
      [...new Set(rows.map((x) => x[0]))].map((g) => [g, rows.filter((x) => x[0] === g).length]),
    ),
    requests,
    recipes: Object.fromEntries(registry),
  };
  console.log(['group\tcase\texpected\tactual', ...rows.map((a) => a.join('\t'))].join('\n'));
  console.error(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
}
