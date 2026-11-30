-- Street routes. `route` is the street path of a leg (JSON: src, km, segs, path as an encoded polyline),
-- `trail` a tiny version for the "trip so far" line, `plan` the winner + route prepared when the poll closes.
-- All empty = the straight-line route (as before).
ALTER TABLE legs ADD COLUMN route TEXT;
ALTER TABLE legs ADD COLUMN trail TEXT;
ALTER TABLE legs ADD COLUMN plan TEXT;
