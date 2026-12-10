-- Apply transactionally after checkpoint1. No operational records changed.
CREATE TABLE diva_reliability.publication_state (
 target text PRIMARY KEY CHECK(target IN ('elixir','gifting')),
 phase text NOT NULL DEFAULT 'idle' CHECK(phase IN ('idle','publishing','uncertain')),
 run_id uuid,
 expected_digest text,
 started_at timestamptz,
 last_verified_at timestamptz,
 last_error_code text,
 CHECK(phase='idle' OR (run_id IS NOT NULL AND expected_digest IS NOT NULL))
);
INSERT INTO diva_reliability.publication_state(target) VALUES('elixir'),('gifting');
CREATE TABLE diva_reliability.email_delivery (
 report_date date PRIMARY KEY,
 message_id text NOT NULL UNIQUE,
 status text NOT NULL CHECK(status IN ('sending','sent','uncertain')),
 created_at timestamptz NOT NULL DEFAULT now(),
 verified_at timestamptz,
 gmail_id text,
 last_error_code text
);
REVOKE ALL ON diva_reliability.publication_state,diva_reliability.email_delivery FROM PUBLIC;
