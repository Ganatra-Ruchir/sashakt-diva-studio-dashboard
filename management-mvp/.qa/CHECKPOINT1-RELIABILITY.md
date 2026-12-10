# Checkpoint 1 — isolated reliability foundation (10 December 2026 IST)

Base production source b6d6eab960e376f49911ff0f3b112c4e597419cb. Git branch diva-checkpoint1-20261210; isolated Neon branch br-plain-block-bipvl09b (parent main br-morning-credit-bipm8qtz). Do not promote or point a live application at the test branch. No production data, sheets, credentials, schedules or email settings changed.

## Verified results
- Production read-only snapshot: 127 attendance, 12 orders, 44 assignments, no work-progress rows; 5,617 received = 2,582 assigned + 3,035 stored. Assigned value INR 9,322.00, not earnings.
- Backfill: 47 typed historical assignment events, 2,582 pieces, INR 9,322.00, zero assignment reconciliation mismatches. No guessed dates. Current initial assignments use order date; added stock uses IST event date.
- SQL tests executed on isolated Neon: incremental assignment, initial assignment, decimal calculation, duplicate event prevention, detection of unlogged mutation, transactional outbox coalescing, rollback, claim, same-target claim exclusion, token rejection, backoff, retry, expired lease recovery, success, dead-letter, partial completion, separation of assigned and earned value, duplicate completion protection. Fixtures rolled back; 2 bootstrap jobs remain.
- Legacy request replay: API fingerprint added. Nine extracted-source logic scenarios passed in a mocked JS harness; corresponding Node regression test added to npm test. Historical requests with no immutable fingerprint return 409 rather than a misleading success.
- Production readback: reliability schema absent, test orders absent, counts unchanged at time of audit.

## Artifacts
- db/checkpoint1-reliability.sql: transactional migration with bounded lock timeout and source table locks.
- db/checkpoint1-reliability-tests.sql, db/checkpoint1-financial-tests.sql, db/checkpoint1-completion-tests.sql: isolated SQL regression assertions.
- .qa/checkpoint1-replay.cjs: source replay regression.
- api/index.js: legacy replay fix.

## Release gate / follow-up
- Full npm test, authenticated HTTP end-to-end tests with an isolated connection and genuinely parallel workers not executed in this session. Verify actual application database role can run trigger functions; grant narrowly if needed. Do not run fixtures in production.
- Before production migration, backup, verify current historical ledger reconciliation, run migration transactionally in a quiet maintenance window. Rehearse from a clean branch with all locks and migrations in one transaction. Keep current application and scheduled sync untouched until cutover.
- Checkpoint 2 must implement the independent publisher/worker, destination serialization and stale-publication protection beyond database lease fencing (external API writes cannot be made atomic with PostgreSQL), lease renewal or bounded execution, idempotent snapshot generation, readback and replay/dead-letter handling. The current queue marks whole destination dirty; tab-level dependency optimization can be added without compromising correctness. No Google Sheets or email requests made by this migration.
- A correction/deletion of an existing allocation is detected by reconciliation but has no dedicated signed adjustment workflow yet; block publication if mismatches appear and design explicit audited corrections rather than infer dates. Existing typed ledger derives event capture from the existing transactional audit writes. New records remain the source of truth in Neon. Full completion and failure injection across HTTP and external APIs are still release gates.

## Checkpoint 1 final verification — subsequent CI run
- Tested source commit `c7bf1094a3a567aee1454a48c54821a879e4a0d8`, GitHub Actions run `48477688562`, job `148917187845`: successful. 34 core + 49 business logic + 9 replay + 2 export/archive checks + 29 actual HTTP/PostgreSQL scenarios = 123 successful reported checks. Syntax checks passed separately.
- Clean PostgreSQL 17 fixture executed the exact migration transactionally. Three independent server sessions proved same-destination lock exclusion and concurrent claims for independent destinations. Actual HTTP requests verified manager/owner login, studio scoping, stock, replay conflicts, completion, earned value, attendance, logout/revocation and database reconciliation. All data and credentials in CI are synthetic; local connection bypass is test-only and production TLS handshake is not asserted. Earlier connector claim experiment used a reused backend PID, so concurrency evidence is the CI run, not that experiment.
- Production read-only recheck: no reliability schema, 127 attendance, 12 orders, 44 assignments, 0 progress and zero checkpoint test orders. Isolated Neon: 47 ledger events, 2,582 assigned pieces, INR 9,322 assigned value, zero ledger mismatches; two queued bootstrap jobs restored.
- This supersedes the earlier pending full npm, HTTP and parallel-worker test notes for the synthetic environment. Production credential/role validation, production TLS smoke test, safe deployment, and real Sheets/email publisher testing remain release gates. No live deployment, spreadsheet writes, automation changes or production migration performed.
- CI: https://github.com/Ganatra-Ruchir/sashakt-diva-studio-dashboard/actions/runs/48477688562
