-- ───────── Journeys ─────────
-- Each "leg" is one trip of one traveler from from_id to to_id. The first leg of a traveler is a "stay"
-- in the start city (from_id = to_id) so the first vote has time to happen.
CREATE TABLE IF NOT EXISTS legs (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  traveler         TEXT    NOT NULL,          -- e.g. 'kugo'
  seq              INTEGER NOT NULL,          -- 1, 2, 3… per traveler
  from_id          INTEGER NOT NULL,
  to_id            INTEGER NOT NULL,
  depart_at        INTEGER NOT NULL,          -- unix ms
  arrive_at        INTEGER NOT NULL,          -- unix ms (moves earlier when guestbook messages boost)
  distance_km      REAL    NOT NULL,
  chosen_by        TEXT    NOT NULL,          -- start | vote | random | admin
  status           TEXT    NOT NULL DEFAULT 'active', -- active | done
  override_city_id INTEGER,                   -- admin's choice for the NEXT destination (wins over votes)
  boost_ms         INTEGER NOT NULL DEFAULT 0,
  UNIQUE (traveler, seq)
);
CREATE INDEX IF NOT EXISTS legs_active ON legs(traveler, status);

-- The cities people can vote for as the destination AFTER this leg arrives.
CREATE TABLE IF NOT EXISTS options (
  leg_id  INTEGER NOT NULL,
  city_id INTEGER NOT NULL,
  votes   INTEGER NOT NULL DEFAULT 0,         -- running total, so reading results is cheap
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

-- ───────── Guestbook ─────────
CREATE TABLE IF NOT EXISTS comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  traveler   TEXT    NOT NULL,
  name       TEXT    NOT NULL,
  message    TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  status     TEXT    NOT NULL,                -- visible | pending | hidden
  boosted    INTEGER NOT NULL DEFAULT 0,      -- 1 once it gave the traveler a speed boost
  author     TEXT    NOT NULL                 -- salted hash, only used for rate limiting
);
CREATE INDEX IF NOT EXISTS comments_status ON comments(status, created_at);
CREATE INDEX IF NOT EXISTS comments_author ON comments(author, created_at);

-- ───────── Supporters wall ─────────
CREATE TABLE IF NOT EXISTS supporters (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  source          TEXT    NOT NULL,           -- kofi | polar | manual
  external_id     TEXT    NOT NULL,           -- customer id / hashed email / manual id
  name            TEXT,                       -- shown only when show_name = 1
  show_name       INTEGER NOT NULL DEFAULT 0,
  first_at        INTEGER NOT NULL,
  last_payment_at INTEGER NOT NULL,
  member_until    INTEGER NOT NULL DEFAULT 0, -- > now  => active subscriber (big duckling)
  hidden          INTEGER NOT NULL DEFAULT 0,
  UNIQUE (source, external_id)
);

-- Webhook ids we already processed (providers retry; this makes handling idempotent).
CREATE TABLE IF NOT EXISTS webhook_events (
  id          TEXT PRIMARY KEY,
  received_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS counters (
  name  TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
