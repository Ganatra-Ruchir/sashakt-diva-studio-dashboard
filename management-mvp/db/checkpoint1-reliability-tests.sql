-- Isolated database only. Assertions roll back fixtures.
SELECT (SELECT count(*) FROM diva_reliability.work_assignment_events) events,(SELECT sum(pieces) FROM diva_reliability.work_assignment_events) ledger_pieces,(SELECT sum(work_value) FROM diva_reliability.work_assignment_events) ledger_value,(SELECT count(*) FROM diva_reliability.assignment_reconciliation) mismatches,(SELECT count(*) FROM diva_reliability.sync_jobs) bootstrap_jobs;

DO $$ DECLARE n integer; a record; t timestamptz:='2026-12-10 18:31:00+00'; BEGIN
 SELECT count(*) INTO n FROM diva_reliability.work_assignment_events;
 BEGIN
  SELECT aa.* INTO a FROM studio_work_assignments aa JOIN studio_work_orders o ON o.id=aa.order_id WHERE o.pieces_received>(SELECT sum(pieces) FROM studio_work_assignments WHERE order_id=o.id) AND aa.completed_date IS NULL LIMIT 1;
  IF a.id IS NULL THEN RAISE EXCEPTION 'No fixture with available stock'; END IF;
  UPDATE studio_work_assignments SET pieces=pieces+1 WHERE id=a.id;
  INSERT INTO audit_log(actor_id,action,entity,entity_id,new_value,created_at) VALUES(NULL,'storage_request','work_order','checkpoint1-test-stock',jsonb_build_object('action','assign_stock','order_id',a.order_id::text,'assignments',jsonb_build_array(jsonb_build_object('beneficiary_id',a.beneficiary_id,'pieces',1,'rate',a.rate))),t);
  IF EXISTS(SELECT 1 FROM diva_reliability.assignment_reconciliation) THEN RAISE EXCEPTION 'Increment reconciliation failed'; END IF;
  IF NOT EXISTS(SELECT 1 FROM diva_reliability.work_assignment_events WHERE assignment_id=a.id AND event_kind='assign_stock' AND recorded_at=t AND work_date='2026-12-11' AND pieces=1 AND work_value=a.rate) THEN RAISE EXCEPTION 'IST event date/value incorrect'; END IF;
  IF (SELECT count(*) FROM diva_reliability.sync_jobs WHERE transaction_key=pg_current_xact_id()::text)<>2 THEN RAISE EXCEPTION 'Outbox coalescing failed'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='intentional rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF (SELECT count(*) FROM diva_reliability.work_assignment_events)<>n OR EXISTS(SELECT 1 FROM diva_reliability.sync_jobs WHERE transaction_key=pg_current_xact_id()::text) THEN RAISE EXCEPTION 'Rollback leaked ledger or jobs'; END IF;
END $$;

DO $$ DECLARE j record; old_token uuid; ok boolean; BEGIN
 BEGIN
 SELECT * INTO j FROM diva_reliability.claim('elixir',1,30);
 IF j.id IS NULL OR j.attempts<>1 OR j.status<>'running' THEN RAISE EXCEPTION 'Claim failed'; END IF;
 IF EXISTS(SELECT 1 FROM diva_reliability.claim('elixir',1,30)) THEN RAISE EXCEPTION 'Concurrent target claim not blocked'; END IF;
 IF diva_reliability.finish(j.id,gen_random_uuid(),true) THEN RAISE EXCEPTION 'Wrong token accepted'; END IF;
 IF NOT diva_reliability.finish(j.id,j.lease_token,false,'HTTP_503') THEN RAISE EXCEPTION 'Failure not recorded'; END IF;
 IF NOT EXISTS(SELECT 1 FROM diva_reliability.sync_jobs WHERE id=j.id AND status='queued' AND available_at>clock_timestamp() AND last_error_code='HTTP_503') THEN RAISE EXCEPTION 'Retry state incorrect'; END IF;
 IF EXISTS(SELECT 1 FROM diva_reliability.claim('elixir',1,30)) THEN RAISE EXCEPTION 'Backoff not honored'; END IF;
 UPDATE diva_reliability.sync_jobs SET available_at=clock_timestamp()-interval '1 second' WHERE id=j.id;
 SELECT * INTO j FROM diva_reliability.claim('elixir',1,30);
 IF j.attempts<>2 THEN RAISE EXCEPTION 'Retry attempt count incorrect'; END IF;
 old_token:=j.lease_token;
 UPDATE diva_reliability.sync_jobs SET lease_until=clock_timestamp()-interval '1 second' WHERE id=j.id;
 SELECT * INTO j FROM diva_reliability.claim('elixir',1,30);
 IF j.attempts<>3 OR j.lease_token=old_token OR diva_reliability.finish(j.id,old_token,true) THEN RAISE EXCEPTION 'Expired lease recovery failed'; END IF;
 ok:=diva_reliability.finish(j.id,j.lease_token,true);
 IF NOT ok THEN RAISE EXCEPTION 'Success acknowledgement returned false'; END IF;
 IF NOT EXISTS(SELECT 1 FROM diva_reliability.sync_jobs WHERE id=j.id AND status='done' AND finished_at IS NOT NULL) THEN RAISE EXCEPTION 'Success state missing'; END IF;
 SELECT * INTO j FROM diva_reliability.claim('gifting',1,30);
 UPDATE diva_reliability.sync_jobs SET attempts=8 WHERE id=j.id;
 ok:=diva_reliability.finish(j.id,j.lease_token,false,'HTTP_503');
 IF NOT ok THEN RAISE EXCEPTION 'Dead-letter acknowledgement failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM diva_reliability.sync_jobs WHERE id=j.id AND status='dead') THEN RAISE EXCEPTION 'Dead-letter state missing'; END IF;
 RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='intentional rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF (SELECT count(*) FROM diva_reliability.sync_jobs WHERE status='queued' AND attempts=0)<>2 THEN RAISE EXCEPTION 'Test state leaked'; END IF;
END $$;

SELECT count(*) FILTER(WHERE status='queued') queued,count(*) FILTER(WHERE status='running') running,count(*) FILTER(WHERE status='done') done,count(*) FILTER(WHERE status='dead') dead FROM diva_reliability.sync_jobs;
