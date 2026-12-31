// No transport. An attempt starts uncertain. A lost response cannot trigger retry.
import { assess, identifier } from './assessment.mjs';
import { VERSION, MIN, HOUR } from './policy.mjs';
export async function trial(db, { event, source, proof, permit, now }) {
  const d = assess(event, source, now, proof);
  if (
    d.status !== 'READY_OFFLINE' ||
    !identifier(permit?.id) ||
    !identifier(permit?.wallet) ||
    permit.scope !== d.scope ||
    permit.body !== proof.body ||
    !Number.isSafeInteger(permit.issued) ||
    permit.issued > now ||
    now - permit.issued >= 15 * MIN ||
    permit.valid !== true
  )
    return false;
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO r2_trials
 SELECT wallet_ref,?,?,?,?,'UNCERTAIN' FROM v3_control WHERE singleton=1
 AND mode='AUTO' AND policy=? AND epoch=? AND wallet_ref=? AND owner_ref=? AND owner_ref!=''
 AND NOT EXISTS(SELECT 1 FROM r2_trials WHERE stamp>?)
 AND NOT EXISTS(SELECT 1 FROM r2_hold WHERE campaign=? AND phase=?)
 AND NOT EXISTS(SELECT 1 FROM r2_inbox WHERE campaign=? AND phase=? AND rev>?)`,
    )
    .bind(
      event.campaign,
      event.phase,
      permit.id,
      now,
      VERSION,
      permit.epoch,
      permit.wallet,
      permit.owner,
      now - 24 * HOUR,
      event.campaign,
      event.phase,
      event.campaign,
      event.phase,
      event.revision,
    )
    .run();
  return result.meta.changes === 1;
}
export async function reconcileTrial(db, { permit, campaign, phase, outcome }) {
  if (!['RECEIVED_SIM', 'REJECTED_SIM'].includes(outcome)) return false;
  const r = await db
    .prepare(
      "UPDATE r2_trials SET outcome=? WHERE permit=? AND campaign=? AND phase=? AND outcome='UNCERTAIN' AND EXISTS(SELECT 1 FROM v3_control WHERE mode!='STOP')",
    )
    .bind(outcome, permit, campaign, phase)
    .run();
  return r.meta.changes === 1;
}
