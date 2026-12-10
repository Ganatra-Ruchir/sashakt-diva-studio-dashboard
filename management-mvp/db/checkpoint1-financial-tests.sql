-- Isolated branch assertions and aggregate financial diagnostics.
DO $$ DECLARE a record; o record; oid bigint; aid bigint; n integer; BEGIN
 SELECT aa.*,oo.vendor_id,oo.product_id,oo.created_by,oo.received_date,oo.vendor_rate INTO a FROM studio_work_assignments aa JOIN studio_work_orders oo ON oo.id=aa.order_id LIMIT 1;
 IF a.id IS NULL THEN RAISE EXCEPTION 'Fixture unavailable'; END IF;
 BEGIN
 INSERT INTO studio_work_orders(studio_id,received_date,vendor_id,product_id,pieces_received,vendor_rate,created_by,extra_fields,order_reference) VALUES(a.studio_id,'2026-12-08',a.vendor_id,a.product_id,10,2.35,a.created_by,'{}','CHECKPOINT1-TEST-INITIAL') RETURNING id INTO oid;
 INSERT INTO studio_work_assignments(order_id,studio_id,beneficiary_id,pieces,rate) VALUES(oid,a.studio_id,a.beneficiary_id,7,2.35) RETURNING id INTO aid;
 INSERT INTO audit_log(actor_id,action,entity,entity_id,new_value,created_at) VALUES(a.created_by,'storage_request','work_order','checkpoint1-test-initial',jsonb_build_object('action','assign_work','order_id',oid::text,'assignments',jsonb_build_array(jsonb_build_object('beneficiary_id',a.beneficiary_id,'pieces',7,'rate',2.35))),'2026-12-10 10:00+00');
 IF NOT EXISTS(SELECT 1 FROM diva_reliability.work_assignment_events WHERE assignment_id=aid AND work_date='2026-12-08' AND work_value=16.45 AND pieces=7) THEN RAISE EXCEPTION 'Initial date or decimal value incorrect'; END IF;
 IF EXISTS(SELECT 1 FROM diva_reliability.assignment_reconciliation) THEN RAISE EXCEPTION 'Initial assignment mismatch'; END IF;
 BEGIN
 INSERT INTO diva_reliability.work_assignment_events(source_audit_id,assignment_id,order_id,studio_id,beneficiary_id,work_date,pieces,rate,event_kind,recorded_at) SELECT source_audit_id,assignment_id,order_id,studio_id,beneficiary_id,work_date,pieces,rate,event_kind,recorded_at FROM diva_reliability.work_assignment_events WHERE assignment_id=aid;
 RAISE EXCEPTION 'Duplicate ledger event accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 UPDATE studio_work_assignments SET pieces=8 WHERE id=aid;
 IF NOT EXISTS(SELECT 1 FROM diva_reliability.assignment_reconciliation WHERE assignment_id=aid) THEN RAISE EXCEPTION 'Unlogged mutation not detected'; END IF;
 RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='intentional rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF EXISTS(SELECT 1 FROM studio_work_orders WHERE order_reference='CHECKPOINT1-TEST-INITIAL') OR EXISTS(SELECT 1 FROM diva_reliability.assignment_reconciliation) THEN RAISE EXCEPTION 'Fixture leaked'; END IF;
END $$;

WITH a AS (SELECT order_id,sum(pieces) assigned,sum(pieces*rate) val FROM studio_work_assignments GROUP BY 1), g AS (SELECT a.order_id,sum(p.accepted) accepted,sum(p.rejected) rejected FROM studio_work_progress p JOIN studio_work_assignments a ON a.id=p.assignment_id GROUP BY 1) SELECT count(*) orders,sum(o.pieces_received) received,sum(coalesce(a.assigned,0)) assigned,sum(o.pieces_received-coalesce(a.assigned,0)) stored,sum(a.val) assigned_value,sum(coalesce(g.accepted,0)) accepted,sum(coalesce(g.rejected,0)) rejected,count(*) FILTER(WHERE o.pieces_received<coalesce(a.assigned,0) OR coalesce(a.assigned,0)<coalesce(g.accepted,0)+coalesce(g.rejected,0)) stock_mismatch FROM studio_work_orders o LEFT JOIN a ON a.order_id=o.id LEFT JOIN g ON g.order_id=o.id;

SELECT count(*) AS duplicate_month_studio_keys FROM (SELECT month_start,studio FROM public.diva_admin_kpis_v1 GROUP BY 1,2 HAVING count(*)>1) s;

SELECT count(*) FILTER(WHERE earned_income>assigned_value AND assigned_value IS NOT NULL) AS review_earned_vs_assigned, count(*) FILTER(WHERE attendance_entries<>present_entries+absent_entries+other_attendance_entries) attendance_mismatch FROM public.diva_admin_kpis_v1;
