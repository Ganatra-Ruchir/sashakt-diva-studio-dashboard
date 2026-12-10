-- Production deployment: use a single transaction, during a quiet maintenance window.
-- Fail quickly rather than blocking studio staff; rerun from a clean rollback if locked.
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.studio_work_orders, public.studio_work_assignments, public.audit_log IN SHARE ROW EXCLUSIVE MODE;

-- Apply transactionally after verified backup; tested on isolated Neon branch.
CREATE SCHEMA diva_reliability;

CREATE TABLE diva_reliability.work_assignment_events (
 event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, source_audit_id bigint NOT NULL, assignment_id bigint NOT NULL, order_id bigint NOT NULL, studio_id bigint NOT NULL, beneficiary_id bigint NOT NULL,
 work_date date NOT NULL, pieces integer NOT NULL CHECK(pieces>0), rate numeric NOT NULL CHECK(rate>=0), work_value numeric GENERATED ALWAYS AS (pieces*rate) STORED,
 event_kind text NOT NULL CHECK(event_kind IN ('assign_work','assign_stock')), recorded_at timestamptz NOT NULL, UNIQUE(source_audit_id,assignment_id));

CREATE INDEX work_assignment_events_date ON diva_reliability.work_assignment_events(work_date,studio_id);

CREATE VIEW diva_reliability.assignment_reconciliation AS WITH e AS (SELECT assignment_id,sum(pieces) pieces,min(rate) lo,max(rate) hi FROM diva_reliability.work_assignment_events GROUP BY assignment_id) SELECT coalesce(a.id,e.assignment_id) assignment_id,a.pieces current_pieces,e.pieces ledger_pieces,a.rate current_rate,e.lo ledger_min_rate,e.hi ledger_max_rate FROM studio_work_assignments a FULL JOIN e ON e.assignment_id=a.id WHERE a.id IS NULL OR e.assignment_id IS NULL OR a.pieces<>e.pieces OR a.rate IS DISTINCT FROM e.lo OR a.rate IS DISTINCT FROM e.hi;

CREATE FUNCTION diva_reliability.capture_assignment() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public,diva_reliability AS $$
DECLARE expected integer; inserted integer;
BEGIN
 IF NEW.action='storage_request' AND NEW.new_value->>'action' IN ('assign_work','assign_stock') THEN
  expected:=jsonb_array_length(NEW.new_value->'assignments');
  IF expected IS NULL THEN RAISE EXCEPTION 'Missing assignments'; END IF;
  INSERT INTO diva_reliability.work_assignment_events(source_audit_id,assignment_id,order_id,studio_id,beneficiary_id,work_date,pieces,rate,event_kind,recorded_at)
  SELECT NEW.id,a.id,o.id,o.studio_id,a.beneficiary_id,CASE WHEN NEW.new_value->>'action'='assign_work' THEN o.received_date ELSE (NEW.created_at AT TIME ZONE 'Asia/Kolkata')::date END,(x->>'pieces')::int,(x->>'rate')::numeric,NEW.new_value->>'action',NEW.created_at
  FROM public.studio_work_orders o JOIN public.studio_work_assignments a ON a.order_id=o.id AND a.studio_id=o.studio_id CROSS JOIN LATERAL jsonb_array_elements(NEW.new_value->'assignments') x WHERE o.id::text=NEW.new_value->>'order_id' AND a.beneficiary_id=(x->>'beneficiary_id')::bigint;
  GET DIAGNOSTICS inserted=ROW_COUNT;
  IF inserted<>expected THEN RAISE EXCEPTION 'Assignment event did not reconcile'; END IF;
 ELSIF NEW.action='assign_work' AND NEW.entity='assign_work' THEN
  INSERT INTO diva_reliability.work_assignment_events(source_audit_id,assignment_id,order_id,studio_id,beneficiary_id,work_date,pieces,rate,event_kind,recorded_at)
  SELECT NEW.id,a.id,o.id,o.studio_id,a.beneficiary_id,o.received_date,a.pieces,a.rate,'assign_work',NEW.created_at FROM public.studio_work_orders o JOIN public.studio_work_assignments a ON a.order_id=o.id AND a.studio_id=o.studio_id WHERE o.id::text=NEW.entity_id;
 END IF;
 RETURN NEW;
END $$;

INSERT INTO diva_reliability.work_assignment_events(source_audit_id,assignment_id,order_id,studio_id,beneficiary_id,work_date,pieces,rate,event_kind,recorded_at)
SELECT l.id,a.id,o.id,o.studio_id,a.beneficiary_id,CASE WHEN l.new_value->>'action'='assign_work' THEN o.received_date ELSE (l.created_at AT TIME ZONE 'Asia/Kolkata')::date END,(x->>'pieces')::int,(x->>'rate')::numeric,l.new_value->>'action',l.created_at
FROM public.audit_log l JOIN public.studio_work_orders o ON o.id::text=l.new_value->>'order_id' CROSS JOIN LATERAL jsonb_array_elements(l.new_value->'assignments') x JOIN public.studio_work_assignments a ON a.order_id=o.id AND a.studio_id=o.studio_id AND a.beneficiary_id=(x->>'beneficiary_id')::bigint
WHERE l.action='storage_request' AND l.new_value->>'action' IN ('assign_work','assign_stock');

DO $$ BEGIN IF EXISTS(SELECT 1 FROM diva_reliability.assignment_reconciliation) THEN RAISE EXCEPTION 'Historical ledger mismatch: no inferred dates permitted'; END IF; END $$;

CREATE TRIGGER diva_capture_assignment AFTER INSERT ON public.audit_log FOR EACH ROW WHEN (NEW.action IN ('storage_request','assign_work')) EXECUTE FUNCTION diva_reliability.capture_assignment();

CREATE TABLE diva_reliability.sync_jobs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, transaction_key text NOT NULL, target text NOT NULL CHECK(target IN ('elixir','gifting')),
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','done','dead')), attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), available_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz, lease_token uuid,
 created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, last_error_code text, UNIQUE(transaction_key,target), CHECK((status='running')=(lease_token IS NOT NULL AND lease_until IS NOT NULL)));

CREATE INDEX sync_jobs_ready ON diva_reliability.sync_jobs(target,available_at,id) WHERE status IN ('queued','running');

CREATE FUNCTION diva_reliability.enqueue() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public,diva_reliability AS $$
BEGIN
 INSERT INTO diva_reliability.sync_jobs(transaction_key,target) VALUES(pg_current_xact_id()::text,'elixir') ON CONFLICT DO NOTHING;
 IF TG_TABLE_NAME IN ('studio_work_orders','studio_work_assignments','studios','vendors','products','work_assignment_events','beneficiaries') THEN INSERT INTO diva_reliability.sync_jobs(transaction_key,target) VALUES(pg_current_xact_id()::text,'gifting') ON CONFLICT DO NOTHING; END IF;
 RETURN NULL;
END $$;

DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['attendance','studio_work_orders','studio_work_assignments','studio_work_progress','allocations','production','self_income','payments','expenses','income_reviews','beneficiaries','studios','studio_activities','vendors','products','legacy_income_detail','legacy_income_reconciliation','diva_tracker_daily','diva_tracker_monthly'] LOOP EXECUTE format('CREATE TRIGGER diva_enqueue_sync AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION diva_reliability.enqueue()',t); END LOOP; END $$;

CREATE TRIGGER diva_enqueue_ledger AFTER INSERT ON diva_reliability.work_assignment_events FOR EACH STATEMENT EXECUTE FUNCTION diva_reliability.enqueue();

CREATE FUNCTION diva_reliability.claim(p_target text,p_limit integer DEFAULT 20,p_lease_seconds integer DEFAULT 120) RETURNS SETOF diva_reliability.sync_jobs LANGUAGE plpgsql SET search_path=pg_catalog,public,diva_reliability AS $$
BEGIN
 IF p_target IS NULL OR p_target NOT IN ('elixir','gifting') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 900 THEN RAISE EXCEPTION 'Invalid claim parameters'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('diva-sync:'||p_target,0));
 UPDATE diva_reliability.sync_jobs SET status='dead',lease_until=NULL,lease_token=NULL,last_error_code='LEASE_EXHAUSTED',finished_at=clock_timestamp() WHERE target=p_target AND status='running' AND lease_until<=clock_timestamp() AND attempts>=8;
 IF EXISTS(SELECT 1 FROM diva_reliability.sync_jobs WHERE target=p_target AND status='running' AND lease_until>clock_timestamp()) THEN RETURN; END IF;
 RETURN QUERY WITH pick AS (SELECT id FROM diva_reliability.sync_jobs WHERE target=p_target AND attempts<8 AND ((status='queued' AND available_at<=clock_timestamp()) OR (status='running' AND lease_until<=clock_timestamp())) ORDER BY id FOR UPDATE SKIP LOCKED LIMIT p_limit)
 UPDATE diva_reliability.sync_jobs j SET status='running',attempts=j.attempts+1,lease_token=gen_random_uuid(),lease_until=clock_timestamp()+make_interval(secs=>p_lease_seconds) FROM pick WHERE j.id=pick.id RETURNING j.*;
END $$;

CREATE FUNCTION diva_reliability.finish(p_id bigint,p_token uuid,p_success boolean,p_error_code text DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SET search_path=pg_catalog,public,diva_reliability AS $$
DECLARE n integer; BEGIN
 IF p_success IS NULL THEN RAISE EXCEPTION 'Missing outcome'; END IF;
 UPDATE diva_reliability.sync_jobs SET status=CASE WHEN p_success THEN 'done' WHEN attempts>=8 THEN 'dead' ELSE 'queued' END,
 available_at=clock_timestamp()+make_interval(secs=>least(3600,30*power(2,least(attempts-1,7))::int)),finished_at=CASE WHEN p_success OR attempts>=8 THEN clock_timestamp() ELSE NULL END,
 last_error_code=CASE WHEN p_success THEN NULL WHEN p_error_code ~ '^[A-Z0-9_]{1,48}$' THEN p_error_code ELSE 'SYNC_FAILED' END,lease_token=NULL,lease_until=NULL
 WHERE id=p_id AND status='running' AND lease_token=p_token AND lease_until>clock_timestamp(); GET DIAGNOSTICS n=ROW_COUNT; RETURN n=1;
END $$;

INSERT INTO diva_reliability.sync_jobs(transaction_key,target) VALUES('checkpoint1-bootstrap','elixir'),('checkpoint1-bootstrap','gifting');

REVOKE ALL ON SCHEMA diva_reliability FROM PUBLIC;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA diva_reliability FROM PUBLIC;
