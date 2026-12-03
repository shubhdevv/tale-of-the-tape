-- Guests can play: a run may have no owner until someone logs in and claims its score.
-- SQLite can't drop NOT NULL in place, so the table is rebuilt.

CREATE TABLE runs_new (
  id          TEXT    PRIMARY KEY,                               -- 128-bit random; only the browser that played knows it
  user_id     INTEGER REFERENCES users (id) ON DELETE CASCADE,   -- NULL while the run belongs to a guest
  started_at  INTEGER NOT NULL,
  finished_at INTEGER,
  score       INTEGER
);
INSERT INTO runs_new (id, user_id, started_at, finished_at, score)
  SELECT id, user_id, started_at, finished_at, score FROM runs;
DROP TABLE runs;
ALTER TABLE runs_new RENAME TO runs;
CREATE INDEX runs_user ON runs (user_id, started_at);
