-- Apply atomically once on a tested database branch before promoting.
-- No historical records are deleted or rewritten. Existing duplicates cause a failed migration.
CREATE UNIQUE INDEX diva_studio_name_normalized_uq ON studios (lower(btrim(name)));
CREATE UNIQUE INDEX diva_beneficiary_code_normalized_uq ON beneficiaries (lower(btrim(code)));
CREATE UNIQUE INDEX diva_storage_request_receipt_uq ON audit_log (entity_id) WHERE action='storage_request';
ALTER TABLE app_users ADD CONSTRAINT diva_user_beneficiary_studio_fk FOREIGN KEY (beneficiary_id,studio_id) REFERENCES beneficiaries(id,studio_id);
ALTER TABLE diva_batch_enrolments ADD CONSTRAINT diva_enrolment_beneficiary_studio_fk FOREIGN KEY (beneficiary_id,studio_id) REFERENCES beneficiaries(id,studio_id);
ALTER TABLE studio_work_assignments ADD CONSTRAINT diva_assignment_production_studio_fk FOREIGN KEY (production_id,studio_id) REFERENCES production(id,studio_id);
-- Database-side completion guard. Application inserts production and allocation before progress.
CREATE FUNCTION diva_check_progress_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM studio_work_assignments a
   JOIN production p ON p.id=NEW.production_id AND p.studio_id=a.studio_id AND p.work_date=NEW.work_date
   JOIN allocations l ON l.production_id=p.id AND l.studio_id=a.studio_id AND l.beneficiary_id=a.beneficiary_id AND l.pieces=NEW.accepted
   WHERE a.id=NEW.assignment_id
 ) THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Completion does not match assignment studio, date, beneficiary and accepted pieces';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER diva_progress_link_guard BEFORE INSERT OR UPDATE OF assignment_id,production_id,work_date,accepted ON studio_work_progress FOR EACH ROW EXECUTE FUNCTION diva_check_progress_link();
