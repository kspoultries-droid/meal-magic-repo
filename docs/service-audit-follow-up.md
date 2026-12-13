# Service audit follow-up — 2026-12-13

## Completed in this pass
- Team access dialog identifies the selected member by name/contact and explains that the manager dropdown is a different person.
- Suspended members have a direct restore action through the existing owner-authorized, audited RPC. Existing nationwide/city permissions, region and reporting manager are retained.
- Reason guidance states the 3-character minimum; nationwide access replaces misleading city badges.
- Manager bookings have pending, active and completed/cancelled history groups; category/status filtering occurs before 25-row server ranges, with exact totals and URL state.
- Scrolling mobile tabs and isolated bidirectional service/category names.
- Per-service inspection-fee draft control in admin service settings; starts at zero, active-admin-only edit RPC and guard. This is deliberately not a collection or payable fee feature.

## Catalog review candidates — not deleted or merged
- `Asif`, service 1f5cc792-01bf-4ed7-9066-09e57e9cb1e1, active Rs 100: confirm whether test-only before retiring.
- Water Tank Cleaning: 82d108c5-49ae-4e2e-ac41-33767178ea3b, Cleaning, Rs 1500; e741413d-6061-4002-b603-cec5d808e288, Water Supply, Rs 2000. These may have different scope/provider terms; don't merge on name alone.
- Car Wash: bf23b767-5cb2-4c32-b5ab-566d349f7da0 Rs 800; e0fa9d64-6b02-4974-8c38-a804407300e0 Rs 500. Review provider and service scope first.
- Mason/Labour categories 3b4a7c7d-d557-4f14-911a-d73c3cec03d3 and d992e0ac-33b9-4310-982c-96d12eababc3: overlap is a review candidate, not evidence they are identical. Preserve poultry labour.

## Pending decisions/dependencies
- Inspection collection timing (question open), no-work/cancellation terms, fee allocation and accounting; then booking-time policy snapshots, customer notice, exact-once credit and verified settlement. Do not silently subtract uncollected fees from a bill.
- Fixed-price vs diagnostic/quotation service classification and owner-approved rate card.
- Completed work/accrued commission vs confirmed money received; provider cash limits/security and payout reconciliation.
- Salary + quality bonus scorecard, reporting and salary payout workflow for supervisors.
- Suspended/restored and out-of-city supervisor authorization plus quote/payment reconciliation: isolated authenticated financial/lifecycle tests remain; no live booking or payment probe authorized here.
- Physical worker delivery/visit and phone/push tests require devices and operational staffing.
- Broader earlier backlog remains in roadmap.md: restaurant atomic kitchen actions, payment gateway/1Bill activation, actual OTP delivery, launch cleanup and final signed APK.

## Verification
- Automated: all 520 tests in 108 suites passed, including 5 new operations regressions.
- Browser: actual owner reads in Urdu/mobile and English/desktop for Team, named access dialog, guidance and booking history; isolated restore payload preserved target/scope. Actual per-service zero-draft reads, invalid fee validation and failed-save retention passed in both languages.
- Browser: isolated 26-booking fixture proved exact-count next-page navigation, server status/category filters and reset on filter change. No live orders, payments, staff access or rates changed.
- Cloud: inspection_fee_draft exists with default 0; edit RPC denies anonymous execution and verifies active admin; write success and suspended non-admin guard were not exercised with live accounts.
- Build: newest platform build after source changes reported build OK.
