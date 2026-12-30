-- Draft for a separate D1 database. Epoch milliseconds UTC. All names are v3-only.
-- Append policy: restrict DB access. No raw wallet, secrets or raw pages in these tables.
CREATE TABLE IF NOT EXISTS v3_control (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 mode TEXT NOT NULL CHECK(mode IN ('OBSERVE','ASSIST','AUTO','STOP')),
 epoch INTEGER NOT NULL CHECK(epoch>0), policy TEXT NOT NULL,
 wallet_ref TEXT NOT NULL, owner_ref TEXT NOT NULL
);
INSERT OR IGNORE INTO v3_control VALUES(1,'OBSERVE',1,'ink-rc1','','');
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
