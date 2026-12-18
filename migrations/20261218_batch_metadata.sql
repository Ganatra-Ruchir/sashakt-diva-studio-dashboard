-- Optional batch metadata. Existing records remain null and unchanged.
ALTER TABLE diva_batches
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS programme text;
