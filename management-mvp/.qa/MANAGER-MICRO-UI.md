# Manager micro-UI design pass — 9 December 2026

Scope: both workspace templates, manager role only. No API, database, permission, accounting, or authentication changes.

A shared manager-design.css layer defines warm neutral surfaces, solid gold primary actions, outlined secondary actions, consistent type hierarchy and spacing, 48px+ standard mobile input/button targets, active navigation, visible focus and separate semantic attendance colors. The header is light, cards use subtle borders rather than heavy shadows, work lists use clear text hierarchy, and forms use full-width primary actions on mobile. Page-specific updates cover Home KPI/filter layout, Attendance search by name/code and selected-state indicators, Work vendor/order/beneficiary hierarchy and completion date, Storage list rows, History paging and table spacing, More list and back routes, Daily activities input/status/list, and Profile & settings with collapsed password change. Existing forms have programmatically associated labels where a following control is identifiable. Attendance filtering does not change the scope of submitted records. The existing three-day date policy, duplicate prevention and authorization remain unchanged.

## Executed validation
- Source JavaScript syntax checked for both templates.
- Git blob hashes match the isolated test workspace.
- Clean npm ci; 34 helper/source tests, 29 integrated policy/source tests, XLSX round-trip and archive/streaming tests passed (65 scenarios).
- Chromium 158 / Playwright 1.65.2: 122 checks passed at 320, 360, 390 and 1280 CSS pixels across / and /app/. Real HTML, styles and UI scripts served locally with synthetic manager API responses and simulated failed saves. Browser tests covered all eight screens plus vendor details and expanded Settings: viewport fit, manager stylesheet application, no workspace fade, mobile nav targets, date bounds, attendance search, selected colors and retained explicit absent selection, completion selector visibility, More destinations, activity failed-save retention and successful single save, collapsed password section and labelled controls, password visibility toggle, and no page JS errors. The initial selected-color assertion ran before the CSS transition settled; after allowing 240ms the complete suite passed.
- These are browser layout and interaction checks using fixtures, not a complete visual screenshot review, exhaustive accessibility conformance audit, real-device keyboard/rotation test or live Neon integration test. The disposable test runner was not committed. No production records changed.

## Release policy
Stage the integrated commit with production configuration without changing the permanent domain until authenticated release verification passes. Keep admin/owner/beneficiary redesign separate.
