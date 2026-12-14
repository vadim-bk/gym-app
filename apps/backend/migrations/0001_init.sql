CREATE TABLE device_keys (
  id TEXT PRIMARY KEY NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('phone', 'mac')),
  created_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE TABLE log_records (
  id TEXT PRIMARY KEY NOT NULL,
  program_id TEXT NOT NULL,
  date TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX log_records_program_id ON log_records (program_id);

CREATE TABLE exercises (
  id TEXT PRIMARY KEY NOT NULL,
  body TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE programs (
  id TEXT PRIMARY KEY NOT NULL,
  body TEXT NOT NULL,
  accepted_at TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);