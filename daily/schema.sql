CREATE TABLE IF NOT EXISTS pilot (
 id INTEGER PRIMARY KEY CHECK(id=1), first_day TEXT NOT NULL, credential TEXT NOT NULL,
 enabled INTEGER NOT NULL DEFAULT 1, resume_ms INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS daily (
 day TEXT PRIMARY KEY, state TEXT NOT NULL CHECK(state IN ('PENDING','ACK','MATCH','NO_AWARD','REVIEW')),
 prior INTEGER NOT NULL, award INTEGER, latest INTEGER, claimed_ms INTEGER NOT NULL
);

-- Empty when idle. A surviving row has no automatic expiry.
CREATE TABLE IF NOT EXISTS operation (
 id INTEGER PRIMARY KEY CHECK(id=1), owner TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('PRIOR','POST','ACK')),
 day TEXT NOT NULL, started_ms INTEGER NOT NULL
);
