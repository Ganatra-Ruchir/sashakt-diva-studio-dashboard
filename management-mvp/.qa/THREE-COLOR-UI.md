# Three-color manager UI and fixed-person allocations

User feedback, 9 December 2026: simplify the manager visual language to three base colors and remove unnecessary controls, especially batch/category and beneficiary selectors from Add pieces for an already-selected person.

## Design rule
White (#FFFFFF), charcoal (#202124), burgundy (#8B1748). Use white surfaces, charcoal text and burgundy for primary actions/active navigation. Ink opacity for dividers and secondary text, no decorative gradients or multicolored cards. Status labels and symbols remain meaningful without color. This is a manager-scoped stylesheet pass, not a guarantee that every inherited styling rule in every state has been visually inspected. Avoid reintroducing fields for context already known; a fixed-person action must not permit reselecting the person. Keep filters only when choosing a new person.

## Implementation
The existing-person allocation editor now shows the selected person's title, available stock, quantity, existing editable rate, Cancel and Add pieces. No select or filter controls are created. Requires an explicit, active, studio-scoped beneficiary ID rather than a name guess. New-person assignment still provides a beneficiary selector and batch/category filtering. Filters now attach only to that selector, never to other filter controls. Existing API validation, request keys, stock transaction, and database code are unchanged. Source-integrity test pins the intentionally changed batch-filter file to its tested content hash.

## Validation
65 existing helper/policy/export/archive checks passed after clean npm ci. 40 new real Chromium fixture checks passed at 320, 360, 390, and 1280 CSS px, across both templates: fixed form fields, stock cap, ID/order/quantity/rate payload, button and surface colors, white dropdowns, new-person filters and assignment, viewport fit, no browser JS errors. The first run revealed a CSS specificity conflict on the save button; fixed and reran. The browser runner was temporary; only the report is committed. No production records changed. Not a full visual review of every manager screen or actual Neon/device testing. Stage without promoting until release gates pass.
