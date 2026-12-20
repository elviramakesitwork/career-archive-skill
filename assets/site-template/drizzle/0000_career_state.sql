CREATE TABLE career_state (
  id INTEGER PRIMARY KEY CHECK (id=1),
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  migrated INTEGER NOT NULL DEFAULT 0
);
