-- Independent release migration: additive only. Rehearsed on an isolated copy of production.
-- Do not also apply migrations 01, 03 or 04: this replaces their required schema changes.
-- Duplicate records must be resolved separately if a unique index fails. No data is deleted or backfilled.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='5min';
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
ALTER TABLE diva_password_reset_requests ADD COLUMN IF NOT EXISTS first_approved_by bigint REFERENCES app_users(id) ON DELETE SET NULL;
ALTER TABLE diva_password_reset_requests ADD COLUMN IF NOT EXISTS first_approved_at timestamptz;
CREATE TABLE IF NOT EXISTS diva_rate_limits (key text PRIMARY KEY, attempts integer NOT NULL, window_start timestamptz NOT NULL DEFAULT now());
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS request_key uuid;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS request_key uuid;
CREATE UNIQUE INDEX IF NOT EXISTS expenses_request_key ON expenses(request_key);
CREATE UNIQUE INDEX IF NOT EXISTS payments_request_key ON payments(request_key);
ALTER TABLE studio_daily_remarks ALTER COLUMN revision SET DEFAULT 1;
CREATE TABLE IF NOT EXISTS diva_catalog_studio_vendors (studio_id bigint NOT NULL REFERENCES studios(id) ON DELETE CASCADE,vendor_id bigint NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,PRIMARY KEY(studio_id,vendor_id));
INSERT INTO diva_catalog_studio_vendors(studio_id,vendor_id) SELECT 1,v.id FROM vendors v WHERE v.id IN (4,5,6) AND EXISTS(SELECT 1 FROM studios WHERE id=1) ON CONFLICT DO NOTHING;
CREATE UNIQUE INDEX IF NOT EXISTS vendors_name_ci ON vendors(lower(btrim(name)));
CREATE UNIQUE INDEX IF NOT EXISTS products_name_ci ON products(lower(btrim(name)));
CREATE INDEX IF NOT EXISTS swp_assignment ON studio_work_progress(assignment_id) INCLUDE(accepted,rejected);
CREATE INDEX IF NOT EXISTS swa_open_by_studio ON studio_work_assignments(studio_id,order_id) WHERE completed_date IS NULL;
CREATE INDEX IF NOT EXISTS swa_beneficiary ON studio_work_assignments(beneficiary_id,studio_id);
CREATE INDEX IF NOT EXISTS swo_studio_received ON studio_work_orders(studio_id,received_date);
CREATE INDEX IF NOT EXISTS production_date_studio ON production(work_date,studio_id);
CREATE INDEX IF NOT EXISTS allocations_beneficiary ON allocations(beneficiary_id,studio_id);
CREATE INDEX IF NOT EXISTS attendance_studio_day ON attendance(studio_id,work_date);
CREATE INDEX IF NOT EXISTS audit_storage_request ON audit_log(entity_id) WHERE action='storage_request';
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS payments_beneficiary ON payments(beneficiary_id,studio_id,payment_date);
CREATE INDEX IF NOT EXISTS beneficiaries_studio ON beneficiaries(studio_id) WHERE code NOT LIKE 'DEMO-%';
CREATE INDEX IF NOT EXISTS activities_studio_day ON studio_activities(studio_id,activity_date);
CREATE INDEX IF NOT EXISTS app_users_beneficiary ON app_users(beneficiary_id);
CREATE UNIQUE INDEX IF NOT EXISTS self_income_one_per_day ON self_income(beneficiary_id,studio_id,work_date);
COMMIT;
-- Migration 02: apply role-level timeouts separately, only after confirming the actual app role.
