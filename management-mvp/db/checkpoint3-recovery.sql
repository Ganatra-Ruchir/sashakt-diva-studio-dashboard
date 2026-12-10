-- No beneficiary data is duplicated: only per-tab SHA-256 digests and bounds.
ALTER TABLE diva_reliability.publication_state ADD COLUMN verification_manifest jsonb;
ALTER TABLE diva_reliability.publication_state ADD CONSTRAINT verification_manifest_array CHECK(verification_manifest IS NULL OR jsonb_typeof(verification_manifest)='array');
