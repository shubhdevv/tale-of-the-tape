-- Accounts, sessions and scored runs for the leaderboard.

CREATE TABLE users (
  id          INTEGER PRIMARY KEY,
  username    TEXT    NOT NULL UNIQUE COLLATE NOCASE, -- "Khabib" and "khabib" are the same name
  pw_hash     TEXT    NOT NULL,                      -- PBKDF2-SHA256, base64
  pw_salt     TEXT    NOT NULL,                      -- 16 random bytes, base64
  best        INTEGER NOT NULL DEFAULT 0,
  best_at     INTEGER,                               -- when the best was first reached (breaks leaderboard ties)
  games       INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);
CREATE INDEX users_leaderboard ON users (best DESC, best_at ASC);

-- Only a SHA-256 of the session token is stored, so a leaked table can't be used to log in.
CREATE TABLE sessions (
  token_hash  TEXT    PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

-- A run is opened when a game starts and closed once with its final score.
CREATE TABLE runs (
  id          TEXT    PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  started_at  INTEGER NOT NULL,
  finished_at INTEGER,
  score       INTEGER
);
CREATE INDEX runs_user ON runs (user_id, started_at);

-- Failed logins, for throttling password guessing.
CREATE TABLE login_failures (
  username    TEXT    NOT NULL COLLATE NOCASE,
  at          INTEGER NOT NULL
);
CREATE INDEX login_failures_user ON login_failures (username, at);
