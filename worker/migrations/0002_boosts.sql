-- Speed boosts (cheers and new supporters). The site uses recent rows to animate the sprint
-- smoothly and to show "Thank you!" bubbles.
CREATE TABLE IF NOT EXISTS boosts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  traveler   TEXT    NOT NULL,
  leg_id     INTEGER NOT NULL,
  kind       TEXT    NOT NULL,          -- cheer | supporter
  name       TEXT,                      -- public name, or NULL
  ms         INTEGER NOT NULL,          -- how much earlier the traveler arrives
  window_ms  INTEGER NOT NULL,          -- how long the extra speed is spread over (for the animation)
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS boosts_recent ON boosts(traveler, created_at);
