import { NOW, scenario, cases } from './src/fixtures.mjs';
import { route, MIN } from './src/policy.mjs';
import { plan, recover, propose } from './src/agents.mjs';
console.log('PKI v3  /  Simulasi offline  /  0 pengiriman');
for (const [i, [title]] of cases.entries()) {
  const d = route(scenario(i), NOW, 'ASSIST');
  console.log(title.padEnd(25), d.status, d.action, d.reasons.join(',') || 'OK');
}
const opts = {
  sources: ['alpha', 'beta'].map((id, i) => ({
    id,
    last: NOW - (i + 1) * MIN,
    due: NOW,
    enabled: true,
    failures: 0,
  })),
  history: Array.from({ length: 6 }, (_, i) => ({
    actor: 'owner',
    source: 'alpha',
    campaign: 'demo' + i,
    label: 'useful',
    time: NOW,
  })),
  tick: 1,
  now: NOW,
  budget: { read: 0 },
  paused: false,
};
console.log('A+B', plan(opts), 'Eksplorasi', plan({ ...opts, tick: 5 }));
console.log('C', recover({ operation: 'READ', signal: 'timeout' }, NOW));
console.log('D', propose({ parserErrors: 3 }));
console.log('E', JSON.stringify(route(scenario(2), NOW, 'AUTO').trace));
import { dryCycle } from './src/cycle.mjs';
import { memory } from './tests/local.mjs';
const db = memory();
const page = scenario(3, { source: 'alpha' });
console.log('Satu siklus dengan SQLite sementara');
console.log(
  JSON.stringify(
    await dryCycle(db, {
      ...opts,
      fixtures: { alpha: { signal: 'OK', page } },
      metrics: { parserErrors: 3 },
    }),
    null,
    2,
  ),
);
db.close();
