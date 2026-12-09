# Diva Studio — mobile-first experience standard

## Objective
A studio manager should be able to complete a routine task on a small phone without learning the ERP's internal structure. Prefer predictable navigation, one purpose per screen, and gradual disclosure of less-used features. Consumer apps are interaction references, not visual templates.

## Screen ownership
| Destination | Owns | Does not own |
| --- | --- | --- |
| Home | Status, current month, useful summaries | Data entry, duplicated navigation |
| Attendance | Date, batch/category filters, attendance status and save | Orders, activity logging, settings |
| Work | Receive/assign work and complete pending work | Daily activity logs, account settings |
| Storage | Remaining stock from existing orders, allocate stored pieces | New receipt creation, earning claims |
| More | Entry points to History, Daily activities, Profile & settings | Operational forms |
| History | Search and review recorded work | Creating new records |
| Daily activities | Activity name, date, optional notes, saved activities for date | Work completion and attendance |
| Profile & settings | Account/profile preferences | Operational entries |

Keep all operational data, access control, accounting and date constraints unchanged by presentation work. Do not hide critical workflows merely to reduce visual density.

## Design rules
1. One primary task per screen. Related actions may share a clear section; unrelated actions have their own destination.
2. Five persistent manager destinations: Home, Attendance, Work, Storage, More.
3. Every navigation destination has an icon and label, active state, and accessible name. More is a real destination rather than a miscellaneous pop-up.
4. Keep bottom navigation within the device safe area. Do not hide content beneath it or trap keyboard focus.
5. Use touch targets approximately 48 CSS px on phones; check adjacent controls and accessibility exceptions individually.
6. Inputs use 16px mobile text where practical, visible labels, correct input types, and meaningful defaults.
7. Show a single actionable primary control per task; secondary controls must be visually quieter.
8. Prefer progressive disclosure for infrequent operations, not nested screens for every tiny action.
9. Keep visible date labels accurate. Default to today IST; managers may choose the prior two calendar days according to server policy.
10. Preserve selected dates and filters during a task when safe. Clear account-specific state on logout or account change.
11. Do not use color alone for selected, pending, saved or error status.
12. Use plain-language labels such as Receive work, Save attendance, Mark complete, and Stored pieces.
13. Avoid repeating the same links on a dashboard when persistent navigation already provides them, unless a contextual call to action is necessary.
14. Distinguish physical receipt, allocation, accepted pieces, earned income and payment. Never combine them merely to simplify a card.
15. Show loading, empty, error, offline and saved states; never imply success before the server confirms it.
16. Keep unsaved form values on failed requests. Prevent duplicate submission while saving.
17. Use text nodes for user-generated names/notes, not HTML insertion.
18. Avoid requiring a gesture alone to access essential actions.
19. Support keyboard operation, visible focus and reduced motion.
20. Use one typography hierarchy, consistent spacing, restrained gold accent and neutral backgrounds.
21. Keep destructive/financially consequential actions clear and intentional; preserve confirmations and audit trails.
22. Make search and filtering proportional to list length; do not force unnecessary filter selection.
23. Keep beneficiary UI simple and retain Gujarati/English labels. Do not introduce manager controls to beneficiary screens.
24. Admin/owner tools remain role-scoped. A compact mobile manager workflow does not imply changes to admin permissions.
25. Validate at 320, 360, 390, 430, 768 and desktop widths, with zoom, keyboard, slow/offline network and actual device behavior.
26. Verify contrast, labels, focus order and targets against WCAG 2.2; a CSS target-size rule alone is not accessibility conformance.
27. Before release, test actual authenticated pages, long lists, form failure/retry, browser back behavior, keyboard overlay and safe-area handling.

## Research references
- Android navigation bar: https://developer.android.com/develop/ui/compose/components/navigation-bar
- Apple tab bars: https://developer.apple.com/design/human-interface-guidelines/tab-bars
- Nielsen Norman Group, progressive disclosure: https://www.nngroup.com/articles/progressive-disclosure/
- Material touch-target metrics: https://m1.material.io/layout/metrics-keylines.html
- WCAG 2.2: https://www.w3.org/TR/WCAG22/

## Implemented in this source change
Both HTML templates: manager five-destination navigation with a fixed mobile bottom bar, Home label, More screen, dedicated Daily activities mount, scoped manager mobile sizing/focus styles, removal of redundant Home shortcuts, accurate attendance date label and retention of a valid selected date. The manager helper places the completion date inside Work, not globally, and mounts the activity form only on Daily activities. Activity save retains input on failure, disables repeat submission, isolates the generic submit handler, and shows saved entries for the selected date.

## Validation and limitations
65 prior helper/policy/export/archive regression scenarios passed in isolated workspace. 24 new jsdom checks passed (16 real template navigation/screen/date checks across both templates and 8 helper workflow checks). JavaScript syntax validated. Source blobs matched sandbox Git object hashes. No API or database changes in this UX patch. No production website access or production promotion. The DOM tests are not screenshot or real-device validation; keyboard viewport, visual layout, actual network failure, complete authenticated navigation and owner/admin/beneficiary screens still require browser QA. The temporary DOM runner is not checked into the repo. Future UX work: simplify order list and new-order form, improve attendance roster scan/search, optimize history and reports, reduce competing styling layers and duplicate templates, and test with studio managers before a broader redesign.
