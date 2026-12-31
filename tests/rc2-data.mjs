import { NOW as now } from '../src/fixtures.mjs';
import { HOUR } from '../src/policy.mjs';
export const source = 'partner';
export function event(changes = {}) {
  return {
    campaign: 'coral',
    phase: 'early',
    revision: 1,
    kind: 'OPEN',
    chain: 57073,
    start: now - HOUR,
    end: now + HOUR,
    text: 'Ink NFT. Free mint. WL open.',
    contract: 'unpublished',
    fees: ['0', '0', '0'],
    tasks: 'none',
    form: { name: 'wallet', label: 'Public wallet address', button: 'Join allowlist', link: 'wrap' },
    ...changes,
  };
}
export function snapshot(e = event()) {
  const scope = [source, e.campaign, e.phase, e.revision].join('/'),
    body = JSON.stringify(e);
  const rule = { scope, start: e.start, end: e.end, effect: 'ALLOW', operation: 'participant.form' };
  return {
    event: e,
    source,
    now,
    proof: {
      scope,
      body,
      checked: now,
      independentOrigin: true,
      privateAddressOnly: true,
      statusLookup: true,
      approvedRecipient: true,
      adapterReviewed: true,
      precontract: true,
      freePhase: true,
      noAssets: true,
      rules: { platform: { ...rule }, publisher: { ...rule } },
    },
    permit: {
      scope,
      body,
      id: 'sim1',
      valid: true,
      owner: 'owner',
      wallet: 'wallet1',
      epoch: 2,
      issued: now,
    },
  };
}
