// Local parser only. No Wrangler CLI commands, sign-in or resource resolution.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
let attempts = 0;
globalThis.fetch = net.Socket.prototype.connect = () => {
  attempts++;
  throw Error('Network disabled');
};
process.env.WRANGLER_SEND_METRICS = 'false';
const {unstable_readConfig} = require('wrangler');
const file = path.resolve('wrangler.off.jsonc');
const cfg = unstable_readConfig({config:file});
assert.deepEqual(cfg.vars,{MODE:'OFF',FIRST_DAY:''});
assert.equal(cfg.workers_dev,false);
assert.equal(cfg.preview_urls,false);
assert.deepEqual(cfg.routes,[]);
assert.deepEqual(cfg.triggers.crons,[]);
assert.equal(cfg.compatibility_date,'2026-10-01');
assert.equal(cfg.d1_databases.length,1);
assert.equal(cfg.d1_databases[0].binding,'DB');
assert.equal(path.resolve(cfg.main),path.resolve('daily/worker.mjs'));
assert.equal(fs.existsSync(cfg.main),true);
assert.equal(attempts,0);
console.log('PASS Wrangler',require('wrangler/package.json').version,'parse OFF; crons/routes empty; preview/workers.dev disabled; DB placeholder only; network=0');
