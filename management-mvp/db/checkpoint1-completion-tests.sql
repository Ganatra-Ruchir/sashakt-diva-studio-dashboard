-- Isolated database only. Rolls back test work.
DO $$ DECLARE a record; pr bigint; accepted integer:=1; rejected integer:=0; d date; BEGIN
 SELECT aa.*,o.vendor_id,o.product_id,o.vendor_rate,o.created_by,o.received_date INTO a FROM studio_work_assignments aa JOIN studio_work_orders o ON o.id=aa.order_id WHERE aa.pieces>=2 AND aa.completed_date IS NULL LIMIT 1;
 IF a.id IS NULL THEN RAISE EXCEPTION 'No completion fixture'; END IF;
 d:=a.received_date;
 BEGIN
 INSERT INTO production(studio_id,work_date,vendor_id,product_id,pieces_provided,pieces_completed,vendor_rate,created_by,extra_fields) VALUES(a.studio_id,d,a.vendor_id,a.product_id,accepted+rejected,accepted,a.vendor_rate,a.created_by,'{}') RETURNING id INTO pr;
 INSERT INTO allocations(production_id,studio_id,beneficiary_id,pieces,rate) VALUES(pr,a.studio_id,a.beneficiary_id,accepted,a.rate);
 INSERT INTO studio_work_progress(assignment_id,work_date,accepted,rejected,production_id,recorded_by,request_key) VALUES(a.id,d,accepted,rejected,pr,a.created_by,'checkpoint1-test-complete');
 IF NOT EXISTS(SELECT 1 FROM allocations WHERE production_id=pr AND income=accepted*a.rate) THEN RAISE EXCEPTION 'Earned income not equal accepted pieces times rate'; END IF;
 IF (SELECT sum(pieces) FROM diva_reliability.work_assignment_events WHERE assignment_id=a.id)<>a.pieces THEN RAISE EXCEPTION 'Completion changed assigned value'; END IF;
 IF EXISTS(SELECT 1 FROM diva_reliability.assignment_reconciliation) THEN RAISE EXCEPTION 'Completion invalidated ledger'; END IF;
 IF (SELECT count(*) FROM diva_reliability.sync_jobs WHERE transaction_key=pg_current_xact_id()::text AND target='elixir')<>1 THEN RAISE EXCEPTION 'Completion did not enqueue exactly once'; END IF;
 IF EXISTS(SELECT 1 FROM diva_reliability.sync_jobs WHERE transaction_key=pg_current_xact_id()::text AND target='gifting') THEN RAISE EXCEPTION 'Completion changed assignment-only tracker'; END IF;
 BEGIN
 INSERT INTO studio_work_progress(assignment_id,work_date,accepted,rejected,production_id,recorded_by,request_key) VALUES(a.id,d,accepted,rejected,pr,a.created_by,'checkpoint1-test-complete');
 RAISE EXCEPTION 'Duplicate completion accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='intentional rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF EXISTS(SELECT 1 FROM studio_work_progress WHERE request_key='checkpoint1-test-complete') THEN RAISE EXCEPTION 'Completion fixture leaked'; END IF;
END $$;

SELECT (SELECT count(*) FROM studio_work_progress) progress,(SELECT count(*) FROM diva_reliability.assignment_reconciliation) mismatches,(SELECT count(*) FROM diva_reliability.sync_jobs) jobs;
