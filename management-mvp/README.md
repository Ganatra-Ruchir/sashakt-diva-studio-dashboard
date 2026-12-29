# Diva Studio Management

Plain JavaScript ERP, Vercel API functions and PostgreSQL. Configure DATABASE_URL only in a server-side environment; never commit credentials or beneficiary records. This snapshot is reconstructed from the hash-verified production deployment and includes the integrated manager date and reporting patches. Install pinned direct dependencies with npm install, run npm test. Lockfile is pending a metadata review. Automated checks cover helpers and source invariants; authenticated staging tests, security review and release approval are required before production promotion. Managers may enter today and the previous two IST calendar days for attendance, new work, completion and daily activity. Admin permissions and existing correction workflows are preserved. The production username migration (citext, normalized unique index and normalization trigger) is required. No live data is needed for the unit checks.

## Next.js migration candidate
See [ARCHITECTURE.md](ARCHITECTURE.md) for deployment boundaries, feature
modules, compatibility scope and release gates. Run `npm run test:next` for
new health and studio regression tests and `npm run build` for the Next.js bundle.
Use an isolated staging database, never production data for test writes.
