# Service audit follow-up — 2026-12-13

## Completed in this pass
- Team access dialog identifies the selected member by name/contact and explains that the manager dropdown is a different person.
- Suspended members have a direct restore action through the existing owner-authorized, audited RPC. Existing nationwide/city permissions, region and reporting manager are retained.
- Reason guidance states the 3-character minimum; nationwide access replaces misleading city badges.
- Manager bookings have pending, active and completed/cancelled history groups; category/status filtering occurs before 25-row server ranges, with exact totals and URL state.
- Scrolling mobile tabs and isolated bidirectional service/category names.
- Active per-service inspection-fee control in admin service settings, default zero. Earlier draft values were not auto-promoted. An active admin can set the fee for new bookings.
- Booking snapshots the fee and atomically debits confirmed EasyLife wallet funds. Insufficient funds roll back both booking and payment; the client must acknowledge the current fee.
- Departure, inspection and work transitions require recorded fee collection. The first departure/inspection/work transition closes automatic pre-departure refund eligibility.
- Cancellation before departure atomically returns the full collected fee to the same wallet, once. Funds after departure/no-work are held pending policy; no invented worker split or revenue.
- Quotation and pending payment use the persisted bill credit once; captured payments are untouched.
- Customer payment notices no longer direct the customer to arrange cash with the provider. Duplicate in-flight clicks are locked and failed bookings retain their fields.
- Suspended category supervisors cannot change checklist configuration.

## Catalog review candidates — not deleted or merged
- `Asif`, service 1f5cc792-01bf-4ed7-9066-09e57e9cb1e1, active Rs 100: confirm whether test-only before retiring.
- Water Tank Cleaning: 82d108c5-49ae-4e2e-ac41-33767178ea3b, Cleaning, Rs 1500; e741413d-6061-4002-b603-cec5d808e288, Water Supply, Rs 2000. These may have different scope/provider terms; don't merge on name alone.
- Car Wash: bf23b767-5cb2-4c32-b5ab-566d349f7da0 Rs 800; e0fa9d64-6b02-4974-8c38-a804407300e0 Rs 500. Review provider and service scope first.
- Mason/Labour categories 3b4a7c7d-d557-4f14-911a-d73c3cec03d3 and d992e0ac-33b9-4310-982c-96d12eababc3: overlap is a review candidate, not evidence they are identical. Preserve poultry labour.

## Pending decisions/dependencies
- Collection timing is booking time; initial rail is the confirmed EasyLife wallet. Pre-departure cancellation refunds the full fee to the same wallet. Post-departure/no-work refund terms and worker/platform allocation remain undecided. Collections stay in a held-funds liability account, not commission revenue. Remaining full-service settlement is not activated by inspection collection.
- Fixed-price vs diagnostic/quotation service classification and owner-approved rate card.
- Completed work/accrued commission vs confirmed money received; provider cash limits/security and payout reconciliation.
- Salary + quality bonus scorecard, reporting and salary payout workflow for supervisors.
- Suspended/restored and out-of-city branches plus quote/payment reconciliation passed isolated SQL regressions. Independent live identities and financial/device pilot remain unverified.
- Physical worker delivery/visit and phone/push tests require devices and operational staffing.
- Broader earlier backlog remains in roadmap.md: restaurant atomic kitchen actions, payment gateway/1Bill activation, actual OTP delivery, launch cleanup and final signed APK.

## Verification
- Automated: all 520 tests in 108 suites passed, including 5 new operations regressions.
- Browser: actual owner reads in Urdu/mobile and English/desktop for Team, named access dialog, guidance and booking history; isolated restore payload preserved target/scope. Actual per-service zero-draft reads, invalid fee validation and failed-save retention passed in both languages.
- Browser: isolated 26-booking fixture proved exact-count next-page navigation, server status/category filters and reset on filter change. No live orders, payments, staff access or rates changed.
- Cloud: inspection_fee_draft exists with default 0; edit RPC denies anonymous execution and verifies active admin; write success and suspended non-admin guard were not exercised with live accounts.
- Build: newest platform build after source changes reported build OK.

## Inspection follow-up verification — 2026-12-13
- Automated: all 525 tests in 109 suites passed, including 5 fee-presentation rules. Applied SQL loaded verbatim into disposable PostgreSQL: 17 scenarios passed (wallet balance, zero fee, stale fee consent, rollback, immutable snapshot, full refund, repeat cancellation, departure/cancel race, concurrent wallet spending, unpaid dispatch/inspection/start, quote increase/decrease, captured-payment preservation, suspended and wrong-city staff branches, checklist suspension/restoration). Scope predicates and ancillary tables are fixture dependencies; these are not independent live-account certification.
- Browser: actual signed-in admin read confirms active fee 0; failed/invalid saves intercepted. UR 411px / EN 1280px booking fee consent, sufficient/insufficient/zero balance, double-click lock, rejected draft retention, isolated success navigation, paid/en-route/refunded tracking passed. All money and booking writes were intercepted; no real rates/staff access/bookings/balances changed.
- Cloud readback: snapshot columns and corrected quotation function exist; authenticated direct booking insert/update and anonymous booking RPC denied. All 33 service active fees remain 0; 3 active company payment accounts exist. Their bank rails and funds were not independently verified.
- Physical worker arrival/departure, actual bank confirmation, original-rail external refund and remaining service settlement are not certified.


## Safe service pricing — 2026-12-13
- Active admins choose fixed vs inspection/quotation for each service. Fixed pricing requires a positive catalog price, at least 10 characters of included work/exclusions and zero inspection fee. Catalog price editing remains in the existing service manager.
- New bookings snapshot mode, catalog price and included work; client consent is checked against the current price, mode and fixed scope under the service row lock. Legacy bookings retain their old workflow. Catalog edits never rewrite booked scope or fee.
- New quotation bookings require a customer-approved quotation before work starts. Fixed bookings can start without an unnecessary quote; any bill change uses an approved quote. Pending extra quotes still block work.
- Customers see fixed price vs estimate before booking. Providers see booked scope and quotation requirements; no collection or payout is inferred from these labels.
- Asif (previously active Rs 100) is now inactive; the original service and history remain. No duplicate service/category was merged and poultry labour remains unchanged.
- All 33 service rows remain in quotation mode and fees remain unchanged. No guessed fixed scope or new price was assigned.

### Competitor evidence correction
The earlier statements about 80% fixed services, an 80/20 cancelled-inspection split, Rs 1000–2000 worker deposits and a Rs 10000 cash limit were not verified from the official public pages reviewed. They are not EasyLife policies and were not implemented.
- Mahir public terms: https://mahircompany.com/terms-conditions
- Mahir public FAQs: https://mahircompany.com/faqs
- Urban Company public help: https://www.urbancompany.com/helpcenter
- Urban Company painting example: https://www.urbancompany.com/mumbai-painting-vc — service/location-specific terms, not a universal cancellation rule or Pakistan policy.

### Verification
- Automated: 530 tests / 110 suites passed. Applied migrations 0125, 0127, 0128, 0129 and 0130 loaded verbatim into disposable PostgreSQL: 25 scenarios passed, including scope/price/mode staleness, fixed zero inspection, immutable snapshots, quotation approval before work, fee debit/refund/races and scoped staff denial. Authorization helper dependencies are fixtures, not live identity certification.
- Browser: actual signed-in admin pricing read in EN 1280x1800 and UR 411x709. Intercepted settings writes verify zero inspection for fixed, minimum included scope, failed draft retention and successful returned-ID payload; fixed, paid-quotation and zero-fee quotation booking disclosures/payloads/rejection retention passed. Fixed success navigation passed. Screenshot review completed. No real rates/bookings/wallet balances changed by browser tests.
- Cloud: 5 pricing/scope columns exist; scope guard exists; anonymous new-booking RPC denied and authenticated execution allowed. Asif inactive readback confirmed. Live worker/collection/refund tests are still not authorized or certified.
- Build: newest platform entry after source changes reports build OK.

### Still open
- Decide post-departure/no-work refund criteria and verified worker/platform distribution; existing funds remain held pending finance review, not automatic 80/20 revenue.
- Full-service collection verification, commissions/payout reconciliation, worker cash/security thresholds and supervisor salary/quality bonus workflow.
- Review overlapping tank/car-wash/labour records individually before retiring any; no name-only merging.
- Authorized operational pilot with independent staff/provider/customer identities and physical devices.

## Remaining-work pass — 2026-12-13
- Read-only collection review now separates payment capture/refunds, held inspection fees and accrued commission without changing settlement policy.
- Atomic restaurant/kitchen and physical rider handover completed; 537 Vitest and 53 isolated SQL scenarios passed. New bilingual browser checks and existing service-mode flows passed with writes intercepted.
- Full evidence and external/decision dependencies: remaining-work-verification-2026-12-13.md. No independent live financial/device certification or automatic post-departure distribution.

## Post-departure refund decision and implementation — 2026-12-13
- Owner approved case-specific financial review: verified worker fault/work-not-provided receives a full wallet refund; customer cancellation permits only reviewed documented expense, with the remainder returned to the same wallet.
- Active-admin review now requires private evidence for positive customer-cancellation expense. Retained amounts remain held and are not automatic worker/platform income or payout. Zero-refund decisions remain distinguishable from pending and full refunds.
- 549 Vitest tests, 35 inspection/pricing + 20 kitchen + 8 food-minimum isolated PostgreSQL scenarios, and 9 EN/UR browser checks passed. Duplicate browser submissions were reproduced and fixed with an immediate request lock. Actual admin reads confirmed no live collected inspection cases; all write flows were intercepted.
- Evidence: docs/service-post-departure-refund-verification-2026-12-13.md. Live money/device pilot and retained-expense allocation remain open.
