-- Kugo's journey. Each "leg" is one trip from_id -> to_id.
-- The very first leg is a "stay" in the start city (from_id = to_id) so the first vote has time to happen.
CREATE TABLE IF NOT EXISTS legs (
  id               INTEGER PRIMARY KEY,
  from_id          INTEGER NOT NULL,
  to_id            INTEGER NOT NULL,
  depart_at        INTEGER NOT NULL,      -- unix ms
  arrive_at        INTEGER NOT NULL,      -- unix ms
  distance_km      REAL    NOT NULL,
  chosen_by        TEXT    NOT NULL,      -- start | vote | random | admin
  status           TEXT    NOT NULL DEFAULT 'active', -- active | done
  override_city_id INTEGER                -- admin's choice for the NEXT destination (wins over votes)
);
CREATE INDEX IF NOT EXISTS legs_status ON legs(status);

-- The 5 cities people can vote for as the destination AFTER this leg arrives.
CREATE TABLE IF NOT EXISTS options (
  leg_id  INTEGER NOT NULL,
  city_id INTEGER NOT NULL,
  votes   INTEGER NOT NULL DEFAULT 0,      -- running total, so reading results is cheap
  PRIMARY KEY (leg_id, city_id)
);

-- One vote per voter per round. `voter` is a salted SHA-256 hash, never a raw IP.
CREATE TABLE IF NOT EXISTS votes (
  leg_id     INTEGER NOT NULL,
  voter      TEXT    NOT NULL,
  city_id    INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (leg_id, voter)
);

CREATE TABLE IF NOT EXISTS counters (
  name  TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
