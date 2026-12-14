# Diva ERP — release gate, 9 December 2026 (IST)

Candidate source: `4cf5feae82b670ba2e958d8c5e3e8954cc65d9d8`. All observations below refer to this candidate's code, not a live production deployment.

## Executed and recorded checks

- Clean `npm ci --ignore-scripts --no-audit --no-fund` completed with a screened, hash-verified dependency lockfile.
- 34 original helper/source checks and 29 integrated policy/source checks passed.
- XLSX report generation, reopening and sample monetary amount passed.
- Archive glob and streaming XLSX compatibility passed after the patched glob override.
- `npm audit --omit=dev --json` reported 0 critical, high, moderate or low advisories at the time of the check. This is not a complete security audit.
- 43 authenticated API-handler checks passed with actual application SQL against a disposable PostgreSQL-compatible PGlite 0.6.3 database. Its schema was reconstructed from QA branch metadata only (28 tables, 17 views, 104 constraints, indexes and three application triggers); all records and accounts were synthetic. The pg transport was adapted to PGlite. No network connection to production or Neon was used by the test runner.
- Authenticated scenarios: case and whitespace normalization, all four role logins, inactive/invalid login rejection, anonymous access, manager date boundaries for attendance, new work, completion and daily activity, historical admin attendance correction, duplicate attendance, cross-studio restrictions, receipt idempotency, stock carry-forward, over-allocation, completion and earnings idempotency, daily activity replay, manager/owner/beneficiary restrictions, admin reset and old-session revocation, forced password change, inventory integrity.
- 10 jsdom 31.0.1 checks passed on the daily-activity UI: manager panel, three-day picker, new-work date bounds, selected completion date, correct API action and date, prevention of bubbling into generic submit, repeat-click suppression, form clearing, logout cleanup, admin isolation.
- Earlier read-only Neon checks found the username column to be CITEXT, normalized unique index and normalization trigger present, no duplicate normalized accounts, no invalid studio reference among the two manager accounts, no duplicate attendance groups, no overallocated orders, no assignment/studio mismatch and no excess work progress.

The local authenticated and UI runners were executed in a temporary sandbox; the sandbox expired before the portable copies could be retrieved for this repository. Results are recorded here, not claimed as included executable regression scripts.

## Outstanding production release gates

- Authenticated browser checks on both desktop and mobile, including password visibility and reset UI.
- Exercise the exact staged build against an authorized isolated Neon test environment using its actual pg connection (the credential transfer for the previous isolated test runner was blocked; do not bypass it or use production credentials).
- Multi-connection transaction/concurrency and network failure tests; performance, backup restoration and comprehensive authorization/security regression.
- Remaining source audit items, including reporting-year semantics, historical attribution, consistent pool/auth architecture, security headers and migration documentation.
- Confirm actual intended manager coverage with authoritative assignments: no invalid foreign keys were found, but active studio coverage was incomplete. No manager accounts were reassigned or activated based on guesses.

Do not mark unexecuted cases as passed. Do not promote until critical release gates are complete. No live application requests, production record writes or production promotion were performed during these checks. No database credentials, schema snapshot, private records or test session tokens are included in this file.
