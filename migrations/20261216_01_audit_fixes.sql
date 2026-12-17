-- Diva ERP audit fixes, part 1 of 4 (2026-12-16).
-- Apply to a Neon branch first, check the app there, then apply to production BEFORE deploying
-- the matching code. Requires 20261214_diva_password_reset_requests.sql.
-- Additive and idempotent (safe to run twice). The only data changes are: expired sessions are
-- deleted, NULL remark revisions become 1, and case-duplicate vendors/products are merged
-- (a NOTICE lists every merge). Everything is in one transaction: any error changes nothing.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';

-- SEC-06 / SEC-07: session housekeeping and idle timeout for owner/admin sessions.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
DELETE FROM sessions WHERE expires_at < now() - interval '1 day';

-- SEC-08: owner account resets need two different owners.
ALTER TABLE diva_password_reset_requests ADD COLUMN IF NOT EXISTS first_approved_by bigint REFERENCES app_users(id) ON DELETE SET NULL;
ALTER TABLE diva_password_reset_requests ADD COLUMN IF NOT EXISTS first_approved_at timestamptz;

-- SEC-05: per-user limits for expensive actions (exports, all-studio dashboards).
CREATE TABLE IF NOT EXISTS diva_rate_limits (
  key text PRIMARY KEY,
  attempts integer NOT NULL,
  window_start timestamptz NOT NULL DEFAULT now()
);

-- DATA-02: request keys make expense and payment saves safe to retry. The columns are new and
-- empty, so building these unique indexes is quick.
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS request_key uuid;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS request_key uuid;
CREATE UNIQUE INDEX IF NOT EXISTS expenses_request_key ON expenses(request_key);
CREATE UNIQUE INDEX IF NOT EXISTS payments_request_key ON payments(request_key);

-- DATA-04: remark revisions always start at 1.
UPDATE studio_daily_remarks SET revision = 1 WHERE revision IS NULL;
ALTER TABLE studio_daily_remarks ALTER COLUMN revision SET DEFAULT 1;

-- MAINT-02: vendors shown for a studio in the catalog report before any work is recorded.
-- Seeded with the values that were hard-coded in api/catalog.js (studio 1: vendors 4, 5, 6).
CREATE TABLE IF NOT EXISTS diva_catalog_studio_vendors (
  studio_id bigint NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  vendor_id bigint NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  PRIMARY KEY (studio_id, vendor_id)
);
INSERT INTO diva_catalog_studio_vendors(studio_id, vendor_id)
SELECT 1, v.id FROM vendors v WHERE v.id IN (4,5,6) AND EXISTS (SELECT 1 FROM studios WHERE id = 1)
ON CONFLICT DO NOTHING;

-- DATA-03: merge vendors/products whose names differ only in case or surrounding spaces, then
-- make such names unique. The oldest row (lowest id) is kept; every single-column foreign key
-- that points at a merged row is moved to it first.
DO $$
DECLARE
  t text; grp record; fk record; moved bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY['vendors','products'] LOOP
    FOR grp IN EXECUTE format(
      'SELECT lower(btrim(name)) AS k, min(id) AS keep, array_agg(id ORDER BY id) AS ids FROM %I GROUP BY 1 HAVING count(*) > 1', t)
    LOOP
      FOR fk IN
        SELECT c.conrelid::regclass AS tbl, a.attname AS col
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
        WHERE c.contype = 'f' AND c.confrelid = t::regclass AND array_length(c.conkey, 1) = 1
      LOOP
        EXECUTE format('UPDATE %s SET %I = $1 WHERE %I = ANY($2) AND %I <> $1', fk.tbl, fk.col, fk.col, fk.col)
          USING grp.keep, grp.ids;
        GET DIAGNOSTICS moved = ROW_COUNT;
        IF moved > 0 THEN RAISE NOTICE '%: moved % rows in %.% to id %', t, moved, fk.tbl, fk.col, grp.keep; END IF;
      END LOOP;
      EXECUTE format('UPDATE %I SET active = (SELECT bool_or(active) FROM %I WHERE id = ANY($2)), last_used_at = (SELECT max(last_used_at) FROM %I WHERE id = ANY($2)) WHERE id = $1', t, t, t)
        USING grp.keep, grp.ids;
      EXECUTE format('DELETE FROM %I WHERE id = ANY($1) AND id <> $2', t) USING grp.ids, grp.keep;
      RAISE NOTICE '%: merged ids % into % ("%")', t, grp.ids, grp.keep, grp.k;
    END LOOP;
  END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS vendors_name_ci ON vendors (lower(btrim(name)));
CREATE UNIQUE INDEX IF NOT EXISTS products_name_ci ON products (lower(btrim(name)));

COMMIT;
