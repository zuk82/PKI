CREATE TABLE IF NOT EXISTS d07_state (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 revision INTEGER NOT NULL,
 body TEXT NOT NULL CHECK(json_valid(body))
);
