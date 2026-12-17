-- Diva ERP audit fixes, part 4 of 4 (2026-12-16). DATA-01 backfill. OPTIONAL: review first.
-- Work assigned through Storage before this fix was saved without the beneficiary's batch, so
-- that work is reported as "Unassigned" and is missing from batch reports. This fills the gap
-- with each beneficiary's CURRENT batch, category and partner: the batch at assignment time
-- was never stored, so a beneficiary who has changed batch since then is attributed to the new
-- one. Run the two preview queries first and decide with the programme team.

-- Preview: assignments without a snapshot, and how many would take each batch.
--   SELECT coalesce(b.batch,'(none)') batch, count(*) FROM studio_work_assignments a
--   JOIN beneficiaries b ON b.id=a.beneficiary_id
--   WHERE a.batch_at_assignment IS NULL AND a.category_at_assignment IS NULL AND a.partner_at_assignment IS NULL
--   GROUP BY 1 ORDER BY 2 DESC;
-- Preview: completed work (allocations) without a batch that came from those assignments.
--   SELECT count(*) FROM allocations al JOIN studio_work_progress w ON w.production_id=al.production_id
--   JOIN studio_work_assignments a ON a.id=w.assignment_id AND a.beneficiary_id=al.beneficiary_id
--   WHERE al.batch_at_work IS NULL AND al.category_at_work IS NULL AND al.partner_at_work IS NULL;

BEGIN;
SET LOCAL statement_timeout = '10min';
SET LOCAL lock_timeout = '5s';

UPDATE studio_work_assignments a
   SET batch_at_assignment = b.batch, category_at_assignment = b.category, partner_at_assignment = b.partner
  FROM beneficiaries b
 WHERE b.id = a.beneficiary_id
   AND a.batch_at_assignment IS NULL AND a.category_at_assignment IS NULL AND a.partner_at_assignment IS NULL
   AND (b.batch IS NOT NULL OR b.category IS NOT NULL OR b.partner IS NOT NULL);

UPDATE allocations al
   SET batch_at_work = a.batch_at_assignment, category_at_work = a.category_at_assignment, partner_at_work = a.partner_at_assignment
  FROM studio_work_progress w
  JOIN studio_work_assignments a ON a.id = w.assignment_id
 WHERE w.production_id = al.production_id AND a.beneficiary_id = al.beneficiary_id
   AND al.batch_at_work IS NULL AND al.category_at_work IS NULL AND al.partner_at_work IS NULL
   AND (a.batch_at_assignment IS NOT NULL OR a.category_at_assignment IS NOT NULL OR a.partner_at_assignment IS NOT NULL);

-- Check the two row counts printed above against the previews, then COMMIT (or ROLLBACK).
COMMIT;
