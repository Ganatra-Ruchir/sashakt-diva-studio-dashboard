# Diva Studio Management – Next.js modular monolith (migration candidate)

## Deployment boundary
One Next.js application on Vercel, one PostgreSQL database on Neon, one existing
cookie-backed authenticated session. React views and API routes share an origin.
The original analytics dashboard at repository root is not changed.

## Folder structure
- `pages/` — Next.js routes, application entry, and responsive views.
- `pages/api/` — thin Next API adapters; existing URLs and HTTP contracts.
- `src/features/` — independent React feature modules (authentication,
  studio directory, monitor/attendance, batch management, monthly reporting,
  role-specific operations).
- `src/components/` — shared product shell, form controls, tables, state helpers.
- `src/client/` — authenticated API client, session lifecycle and canonical
  studio selection rules. No session tokens or personal data in browser storage.
- `api/` — retained, guarded Node.js request handlers, used by both interfaces.
- `lib/` — database connection pool, auth, business rules, SQL and Excel reports.
- `tools/prepare-legacy.cjs` — copies only approved browser assets into public.
- `index.html`, `erp-core.js` and related assets — compatibility application,
  published at /legacy/index.html, using the same permissions and data.
- `tests/` and `.qa/` — new migration tests and existing regression suites.
- repository `migrations/` — existing database changes; no schema rewrite required.

## Center consistency
Studio master IDs are authoritative. Inactive studios stay visible in the admin
directory, with an explicit, authenticated, audited activation action. Active
centers with no activity remain in overview/selection lists with zero counts.
Historical reports may include inactive centers with historical records. Data
refresh occurs after successful mutations; production credentials are untouched.

## Native React versus compatibility
React: login and recovery, required password change, admin studio monitor,
studio create/list/activation/details, daily attendance readout, batch creation
and enrolment, work order register, monthly performance/Excel export,
manager dashboard/attendance, beneficiary daily income.
Legacy compatibility: full operational flows whose React versions have not been
validated (work allocation/storage/completion, attendance correction, historical
income, owner settings, account administration, advanced reports, activities and
beneficiary history). This is a staged migration candidate, not a parity claim.

## Local checks
Install via `npm ci`; `npm test` runs the existing unit and invariant suite,
`npm run test:next` runs migration tests, `npm run build` creates the production
bundle. Set DATABASE_URL **only** on the server, and use an isolated Neon branch
for any write or authenticated integration tests. HTTPS is required for genuine
login and secure cookies. Never copy production personal data to a demo fixture.

## Release gates
1. Run original and migration tests, dependency audit, build and route smoke tests.
2. Deploy a protected preview connected only to a dedicated test database branch.
3. Validate every role and every legacy action in the preview with synthetic data;
   confirm session expiry, access control, spreadsheet exports and date rules.
4. Validate new-studio visibility in directory, monitor, reports, batch selection,
   work and attendance after activation; verify duplicate creation is rejected.
5. Finish React parity for all compatibility workflows and verify mobile/PWA behavior.
6. Review with the owner; only after approval promote the validated preview.
   The prior production deployment and database remain rollback options.

## Data integrity hardening (2026-12-29)
- Centre master ID and beneficiary ID are the canonical keys. Database migration
  `../migrations/20261229_01_integrity_guardrails.sql` adds case/trim unique keys,
  a unique storage idempotency receipt, three studio-aware foreign keys, and
  a progress validation trigger. Apply the migration in one transaction only
  after a branch test and a preflight check; never deduplicate by name alone.
- Batch filters on completed production use `batch_at_work`; backlog uses
  `batch_at_assignment`. Current headcount uses the current roster. Old batch
  attendance, verification and payments without historical snapshots still
  use current membership; those records must not be presented as a verified
  historical batch attribution.
- `lib/reporting-scope.js` centralizes Unicode-safe batch matching using the
  same normalization as batch master keys. `lib/data-integrity.js` powers
  the admin-only `/integrity` page, a one-statement consistent snapshot of
  exact errors, review candidates and centre coverage. A review candidate is
  not an instruction to merge or delete.
- Work order, allocation, progress, production, income and audit writes retain
  existing transaction locks and request-key replay. No asynchronous duplicate
  database is required. Historical source records stay separate from live work.
- This release adds no automatic historical imports or repair jobs. Investigate
  missing manager/self-income submissions, reconcile candidate archive rows
  against source sheets, and validate attendance and payments history before
  migrating them to immutable batch identifiers.

## Admin design system (2026-12-29)
- Native owner/admin pages use a unified white and burgundy visual system,
  accessible icons, a responsive navigation shell, consistent filters, cards,
  numeric columns and paged tables. The scope is Studio Monitor, Studios, Batches,
  Attendance, Work & Vendors, Reports and Data Integrity. Shared sign-in is also
  redesigned; authentication and access rules do not change.
- The legacy full-operations screens keep their existing functionality and receive
  an owner/admin-only compatibility stylesheet. The manager and beneficiary
  workspaces retain their existing layout and operations.
- The monitor displays the actual API `received` quantity rather than the
  previously mismatched `pieces_received` property.
- Browser checks use synthetic records, including mobile width 390px and desktop
  width 1440px, navigation, filters, pagination and both non-admin role workspaces.
  These are not authenticated production-database integration tests.
