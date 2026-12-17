-- Diva ERP audit fixes, part 3 of 4 (2026-12-16). DB-01: indexes for the measured slow queries.
-- CONCURRENTLY builds without blocking saves, but it cannot run inside a transaction: run this
-- file with psql in autocommit mode (psql -f, without --single-transaction), not in a SQL editor
-- that wraps everything in BEGIN/COMMIT. Each statement is idempotent.
-- If a build fails part-way it leaves an INVALID index: DROP INDEX CONCURRENTLY <name>; and rerun.
SET statement_timeout = 0;
SET lock_timeout = '10s';

CREATE INDEX CONCURRENTLY IF NOT EXISTS swp_assignment ON studio_work_progress(assignment_id) INCLUDE (accepted, rejected);
CREATE INDEX CONCURRENTLY IF NOT EXISTS swa_open_by_studio ON studio_work_assignments(studio_id, order_id) WHERE completed_date IS NULL;
CREATE INDEX CONCURRENTLY IF NOT EXISTS swa_beneficiary ON studio_work_assignments(beneficiary_id, studio_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS swo_studio_received ON studio_work_orders(studio_id, received_date);
CREATE INDEX CONCURRENTLY IF NOT EXISTS production_date_studio ON production(work_date, studio_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS allocations_beneficiary ON allocations(beneficiary_id, studio_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS attendance_studio_day ON attendance(studio_id, work_date);
CREATE INDEX CONCURRENTLY IF NOT EXISTS audit_storage_request ON audit_log(entity_id) WHERE action = 'storage_request';
CREATE INDEX CONCURRENTLY IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE INDEX CONCURRENTLY IF NOT EXISTS payments_beneficiary ON payments(beneficiary_id, studio_id, payment_date);
CREATE INDEX CONCURRENTLY IF NOT EXISTS beneficiaries_studio ON beneficiaries(studio_id) WHERE code NOT LIKE 'DEMO-%';
CREATE INDEX CONCURRENTLY IF NOT EXISTS activities_studio_day ON studio_activities(studio_id, activity_date);
CREATE INDEX CONCURRENTLY IF NOT EXISTS app_users_beneficiary ON app_users(beneficiary_id);

-- Data rule: one self-reported income per beneficiary per day (the API already checks this).
-- If this build fails, duplicates exist: find them with
--   SELECT beneficiary_id, studio_id, work_date, count(*) FROM self_income GROUP BY 1,2,3 HAVING count(*) > 1;
-- resolve them with the studio, drop the INVALID index and rerun this statement.
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS self_income_one_per_day ON self_income(beneficiary_id, studio_id, work_date);

ANALYZE studio_work_progress, studio_work_assignments, studio_work_orders, production, allocations,
        attendance, audit_log, sessions, payments, beneficiaries, studio_activities, app_users, self_income;
