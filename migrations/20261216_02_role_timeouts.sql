-- Diva ERP audit fixes, part 2 of 4 (2026-12-16). PERF-02 / REL-02.
-- Database-side time limits for the role in DATABASE_URL, so one slow query or a forgotten open
-- transaction cannot hold connections indefinitely. The app sends the same limits itself on
-- direct connections; this file is what applies them on Neon's pooled endpoint (host name
-- contains "-pooler"), where per-connection settings cannot be sent.
-- Run it connected AS THE APPLICATION ROLE (it changes CURRENT_USER). New sessions pick it up.
-- Long maintenance work (index builds, bulk imports) should start with: SET statement_timeout = 0;
-- Exports raise their own limit per transaction (lib/db.js setLocalTimeout).
ALTER ROLE CURRENT_USER SET statement_timeout = '12s';
ALTER ROLE CURRENT_USER SET lock_timeout = '5s';
ALTER ROLE CURRENT_USER SET idle_in_transaction_session_timeout = '20s';
-- To undo: ALTER ROLE CURRENT_USER RESET statement_timeout; (and the other two)
