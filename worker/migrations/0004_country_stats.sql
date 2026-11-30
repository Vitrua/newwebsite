-- Country leaderboards: running totals of cheers / votes per country, per week (period = Monday's date)
-- and all-time (period = 'all'). Only country codes, nothing about the person.
CREATE TABLE IF NOT EXISTS country_stats (
  kind   TEXT    NOT NULL,   -- cheer | vote
  period TEXT    NOT NULL,   -- 'all' or YYYY-MM-DD (Monday, UTC)
  cc     TEXT    NOT NULL,   -- ISO country code, e.g. IT
  n      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kind, period, cc)
);
