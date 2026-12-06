BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS strips (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  theme TEXT NOT NULL,
  caption TEXT NOT NULL,
  created_at TEXT NOT NULL,
  storage_key TEXT NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS strips_owner ON strips(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS strip_images (
  storage_key TEXT PRIMARY KEY REFERENCES strips(storage_key) ON DELETE CASCADE,
  image TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  expires_at BIGINT NOT NULL
);

COMMIT;
