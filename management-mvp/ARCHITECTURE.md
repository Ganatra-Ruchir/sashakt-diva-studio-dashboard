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
