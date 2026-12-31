-- Draft for a separate D1 database. Epoch milliseconds UTC. All names are v3-only.
-- Append policy: restrict DB access. No raw wallet, secrets or raw pages in these tables.
CREATE TABLE IF NOT EXISTS v3_control (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 mode TEXT NOT NULL CHECK(mode IN ('OBSERVE','ASSIST','AUTO','STOP')),
 epoch INTEGER NOT NULL CHECK(epoch>0), policy TEXT NOT NULL,
 wallet_ref TEXT NOT NULL, owner_ref TEXT NOT NULL
);
INSERT OR IGNORE INTO v3_control VALUES(1,'OBSERVE',1,'ink-rc2','','');
CREATE TABLE IF NOT EXISTS v3_sources (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL, root_id TEXT NOT NULL,
 health TEXT NOT NULL DEFAULT 'NEW', fail_streak INTEGER NOT NULL DEFAULT 0,
 enabled INTEGER NOT NULL DEFAULT 0, last_seen INTEGER, next_due INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS v3_due ON v3_sources(enabled,next_due);
CREATE TABLE IF NOT EXISTS v3_campaigns (
 id TEXT PRIMARY KEY, project_ref TEXT NOT NULL, chain_id INTEGER NOT NULL,
 canonical_ref TEXT NOT NULL, phase TEXT NOT NULL, contract_ref TEXT,
 status TEXT NOT NULL, next_check INTEGER NOT NULL,
 UNIQUE(chain_id, canonical_ref, phase)
);
CREATE TABLE IF NOT EXISTS v3_evidence (
 id TEXT PRIMARY KEY, campaign TEXT NOT NULL REFERENCES v3_campaigns(id),
 source TEXT NOT NULL REFERENCES v3_sources(id), snapshot TEXT NOT NULL,
 field TEXT NOT NULL, value_redacted TEXT NOT NULL, observed INTEGER NOT NULL,
 UNIQUE(campaign,source,snapshot,field)
);
CREATE TABLE IF NOT EXISTS v3_decisions (
 id TEXT PRIMARY KEY, campaign TEXT NOT NULL REFERENCES v3_campaigns(id),
 snapshot TEXT NOT NULL, evaluated INTEGER NOT NULL, policy TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('BLOCK','CLOSED','SKIP','REVIEW','ELIGIBLE')),
 reasons_json TEXT NOT NULL, evidence_refs_json TEXT NOT NULL, trace_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS v3_history ON v3_decisions(campaign,evaluated DESC);
CREATE TABLE IF NOT EXISTS v3_feedback (
 id TEXT PRIMARY KEY, campaign TEXT NOT NULL REFERENCES v3_campaigns(id),
 source TEXT NOT NULL REFERENCES v3_sources(id), actor TEXT NOT NULL,
 label TEXT NOT NULL CHECK(label IN ('useful','irrelevant')), observed INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS v3_recent ON v3_feedback(source,observed DESC);
CREATE TABLE IF NOT EXISTS v3_proposals (
 id TEXT PRIMARY KEY, area TEXT NOT NULL, change_ref TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'PENDING_AUDIT', test_ref TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS v3_cycles (
 id TEXT PRIMARY KEY, started INTEGER NOT NULL, finished INTEGER, status TEXT NOT NULL,
 counts_json TEXT NOT NULL, errors_json TEXT NOT NULL, version TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS v3_budget (
 day_utc INTEGER NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('read','browser','seconds','model')),
 used INTEGER NOT NULL CHECK(used>=0), PRIMARY KEY(day_utc,kind)
);
CREATE TABLE IF NOT EXISTS v3_events (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, at_ms INTEGER NOT NULL, actor TEXT NOT NULL,
 event TEXT NOT NULL, object_ref TEXT NOT NULL, epoch INTEGER NOT NULL
);
-- Reference simulator only. Pending and approved references use synthetic identities.
CREATE TABLE IF NOT EXISTS v3_permits (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('ASSIST','AUTO')),
 epoch INTEGER NOT NULL, scope TEXT NOT NULL, issued INTEGER NOT NULL,
 expires INTEGER NOT NULL CHECK(expires>issued), revoked INTEGER,
 CHECK(expires-issued <= CASE mode WHEN 'ASSIST' THEN 900000 ELSE 86400000 END)
);
CREATE TABLE IF NOT EXISTS v3_simulations (
 wallet_ref TEXT NOT NULL, campaign TEXT NOT NULL, phase TEXT NOT NULL, permit TEXT NOT NULL REFERENCES v3_permits(id),
 epoch INTEGER NOT NULL, stamp INTEGER NOT NULL, mode TEXT NOT NULL, fingerprint TEXT NOT NULL,
 outcome TEXT NOT NULL DEFAULT 'SIMULATED' CHECK(outcome IN ('SIMULATED','UNCERTAIN','CONFIRMED_TEST')),
 PRIMARY KEY(wallet_ref,campaign,phase)
);
CREATE UNIQUE INDEX IF NOT EXISTS v3_once ON v3_simulations(permit) WHERE mode='ASSIST';
CREATE INDEX IF NOT EXISTS v3_cap ON v3_simulations(stamp);
CREATE TABLE IF NOT EXISTS v3_legacy_hold (
 hostname TEXT PRIMARY KEY, reason TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS v3_sim_audit AFTER INSERT ON v3_simulations
BEGIN
 INSERT INTO v3_events VALUES(NULL,NEW.stamp,'simulator','SIMULATED',NEW.permit,NEW.epoch);
END;
CREATE TRIGGER IF NOT EXISTS v3_grant_audit AFTER INSERT ON v3_permits
BEGIN
 INSERT INTO v3_events VALUES(NULL,NEW.issued,NEW.owner,'GRANTED',NEW.id,NEW.epoch);
END;
CREATE TRIGGER IF NOT EXISTS v3_revoke_audit AFTER UPDATE OF revoked ON v3_permits
BEGIN
 INSERT INTO v3_events VALUES(NULL,NEW.revoked,NEW.owner,'REVOKED',NEW.id,NEW.epoch);
END;

-- RC2. New DB only. The observer owns no credentials for external actions.
CREATE TABLE IF NOT EXISTS r2_nonce (
 role TEXT, nonce TEXT, at INTEGER NOT NULL, PRIMARY KEY(role,nonce)
);
CREATE INDEX IF NOT EXISTS r2_nonce_age ON r2_nonce(at);
CREATE TABLE IF NOT EXISTS r2_inbox (
 source TEXT, campaign TEXT, phase TEXT, rev INTEGER, digest TEXT, kind TEXT,
 seen INTEGER, expires INTEGER, verdict TEXT, flags TEXT, recipe TEXT,
 PRIMARY KEY(source,campaign,phase,rev)
);
CREATE INDEX IF NOT EXISTS r2_seen ON r2_inbox(seen);
CREATE TABLE IF NOT EXISTS r2_hold (
 source TEXT, campaign TEXT, phase TEXT, reason TEXT, at INTEGER,
 PRIMARY KEY(source,campaign,phase)
);
CREATE VIEW IF NOT EXISTS r2_current AS
 SELECT i.*, h.reason AS frozen FROM r2_inbox i
 LEFT JOIN r2_hold h USING(source,campaign,phase)
 WHERE i.rev=(SELECT MAX(j.rev) FROM r2_inbox j WHERE j.source=i.source
 AND j.campaign=i.campaign AND j.phase=i.phase);
CREATE TRIGGER IF NOT EXISTS r2_conflict BEFORE INSERT ON r2_inbox
WHEN EXISTS(SELECT 1 FROM r2_inbox WHERE source=NEW.source AND campaign=NEW.campaign
 AND phase=NEW.phase AND rev=NEW.rev AND digest!=NEW.digest)
BEGIN
 INSERT OR IGNORE INTO r2_hold VALUES(NEW.source,NEW.campaign,NEW.phase,'CONFLICT',NEW.seen);
 SELECT RAISE(IGNORE);
END;
CREATE TRIGGER IF NOT EXISTS r2_cancel AFTER INSERT ON r2_inbox
WHEN NEW.kind IN ('CANCEL','CLOSED') OR NEW.verdict='BLOCK'
BEGIN
 INSERT OR IGNORE INTO r2_hold VALUES(NEW.source,NEW.campaign,NEW.phase,NEW.kind,NEW.seen);
END;
CREATE TABLE IF NOT EXISTS r2_slots (
 hour INTEGER, lane TEXT CHECK(lane IN ('base','flex')), source TEXT,
 epoch INTEGER, started INTEGER, result TEXT DEFAULT 'START', PRIMARY KEY(hour,lane)
);
CREATE INDEX IF NOT EXISTS r2_slots_source ON r2_slots(source,started);
CREATE TRIGGER IF NOT EXISTS r2_debit AFTER INSERT ON r2_slots
BEGIN
 INSERT INTO v3_budget VALUES(CAST(NEW.hour/24 AS INTEGER),'read',1)
 ON CONFLICT(day_utc,kind) DO UPDATE SET used=used+1;
 SELECT CASE WHEN (SELECT used FROM v3_budget WHERE day_utc=CAST(NEW.hour/24 AS INTEGER)
 AND kind='read')>48 THEN RAISE(ABORT,'read cap') END;
END;
CREATE TABLE IF NOT EXISTS r2_checks (
 source TEXT, campaign TEXT, phase TEXT, rev INTEGER, digest TEXT, epoch INTEGER,
 checked INTEGER, expires INTEGER, status TEXT, reasons TEXT,
 PRIMARY KEY(source,campaign,phase,rev,epoch)
);
CREATE TABLE IF NOT EXISTS r2_leads (
 source TEXT, slug TEXT, observed INTEGER, status TEXT, PRIMARY KEY(source,slug)
);
CREATE TABLE IF NOT EXISTS r2_trials (
 wallet_ref TEXT, campaign TEXT, phase TEXT, permit TEXT UNIQUE, stamp INTEGER,
 outcome TEXT CHECK(outcome IN ('UNCERTAIN','RECEIVED_SIM','REJECTED_SIM')),
 PRIMARY KEY(wallet_ref,campaign,phase)
);
CREATE TRIGGER IF NOT EXISTS r2_lock_inbox BEFORE UPDATE ON r2_inbox
BEGIN
 SELECT RAISE(ABORT,'append only');
END;
CREATE TRIGGER IF NOT EXISTS r2_lock_history BEFORE DELETE ON r2_inbox
BEGIN
 SELECT RAISE(ABORT,'append only');
END;
CREATE TRIGGER IF NOT EXISTS r2_lock_hold BEFORE DELETE ON r2_hold
BEGIN
 SELECT RAISE(ABORT,'review required');
END;
CREATE INDEX IF NOT EXISTS r2_running ON r2_slots(result,started);
CREATE INDEX IF NOT EXISTS r2_feedback_time ON v3_feedback(observed DESC);
CREATE INDEX IF NOT EXISTS r2_lead_time ON r2_leads(observed DESC);

-- R1. Apply as one batch on a separate copy. Keep RC2 inbox/hold triggers
-- intact. Read evidence from both the inbox and the supplement below.
CREATE TABLE IF NOT EXISTS r3_evidence (
 source TEXT, campaign TEXT, phase TEXT, rev INTEGER, digest TEXT,
 kind TEXT NOT NULL, blocked INTEGER NOT NULL CHECK(blocked IN (0,1)), seen INTEGER NOT NULL,
 PRIMARY KEY(source,campaign,phase,rev,digest)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS r3_reasons (
 source TEXT, campaign TEXT, phase TEXT,
 reason TEXT CHECK(reason IN ('BLOCK','CANCEL','CLOSED','CONFLICT')), at INTEGER NOT NULL,
 PRIMARY KEY(source,campaign,phase,reason)
) WITHOUT ROWID;
-- Keep the original hold time and owner. Otherwise use a fixed priority,
-- including correction of the legacy OPEN/UPDATE label for a local veto.
CREATE TRIGGER IF NOT EXISTS r3_freeze AFTER INSERT ON r3_reasons
BEGIN
 INSERT INTO r2_hold VALUES(NEW.source,NEW.campaign,NEW.phase,NEW.reason,NEW.at)
 ON CONFLICT(source,campaign,phase) DO UPDATE SET reason=excluded.reason
 WHERE r2_hold.reason NOT IN ('OWNER','CONFLICT')
 AND (excluded.reason='CONFLICT' OR excluded.reason='BLOCK'
      OR (excluded.reason='CANCEL' AND r2_hold.reason='CLOSED'));
END;
CREATE TRIGGER IF NOT EXISTS r3_collect AFTER INSERT ON r3_evidence
BEGIN
 INSERT INTO r3_reasons
 SELECT NEW.source,NEW.campaign,NEW.phase,NEW.kind,NEW.seen WHERE NEW.kind IN ('CANCEL','CLOSED')
 UNION ALL SELECT NEW.source,NEW.campaign,NEW.phase,'BLOCK',NEW.seen WHERE NEW.blocked=1
 UNION ALL SELECT NEW.source,NEW.campaign,NEW.phase,'CONFLICT',NEW.seen
 WHERE EXISTS(SELECT 1 FROM r3_evidence WHERE source=NEW.source AND campaign=NEW.campaign
 AND phase=NEW.phase AND rev=NEW.rev AND digest<>NEW.digest)
 OR EXISTS(SELECT 1 FROM r2_inbox WHERE source=NEW.source AND campaign=NEW.campaign
 AND phase=NEW.phase AND rev=NEW.rev AND digest<>NEW.digest)
 ON CONFLICT(source,campaign,phase,reason) DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS r3_no_edit BEFORE UPDATE ON r3_evidence
BEGIN
 SELECT RAISE(ABORT,'append only');
END;
CREATE TRIGGER IF NOT EXISTS r3_no_delete BEFORE DELETE ON r3_evidence
BEGIN
 SELECT RAISE(ABORT,'append only');
END;
-- Backfill only what RC2 retained. Missing events require authoritative replay.
INSERT OR IGNORE INTO r3_evidence(source,campaign,phase,rev,digest,kind,blocked,seen)
 SELECT source,campaign,phase,rev,digest,kind,verdict='BLOCK',seen FROM r2_inbox
 WHERE kind IN ('CANCEL','CLOSED') OR verdict='BLOCK';
CREATE TRIGGER IF NOT EXISTS r3_keep_reason BEFORE UPDATE ON r3_reasons
BEGIN
 SELECT RAISE(ABORT,'append only');
END;
CREATE TRIGGER IF NOT EXISTS r3_keep_history BEFORE DELETE ON r3_reasons
BEGIN
 SELECT RAISE(ABORT,'append only');
END;
