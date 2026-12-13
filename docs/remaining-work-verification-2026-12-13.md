# Remaining work verification — 2026-12-13

## Ready for activation
- Restaurant accept/resume/readiness now uses one authorized row-locked RPC. Sequential server status guards still run inside the transaction; a failure on the second update rolls back the first. Duplicate expected-state requests are harmless, and stale requests cannot reopen progress. Financial fields are not supplied or rewritten by this API.
- The assigned food rider can attest physical packed-food handover after recorded shop arrival, even if the restaurant omitted its kitchen-ready tap. The RPC advances confirmed/preparing food through existing stages and records handover evidence. Pending food, missing arrival, wrong rider, closed orders and unready grocery remain blocked. No elapsed-time auto-pickup.
- Restaurant self/both completion remains unavailable with an assigned rider; platform completion cannot bypass delivery collection.
- Admin > Partners > Services > Collection review separates booked bill, expected outstanding, recorded net capture, held inspection and accrued commission. It is read-only, uses authorized reads, completed-booking server filters and exact 25-row pagination, and retains successful rows when refresh fails. It never declares payout eligibility or edits collection/commission rates.
- Existing Google Maps external navigation is already present; its URL logic remains unchanged. No duplicate integration or paid Google Maps API was introduced.

## Automated tests
- 537 Vitest tests across 111 suites passed, including new financial-evidence and physical-pickup rules.
- 20 disposable PostgreSQL kitchen/pickup scenarios passed using applied 0131 SQL verbatim, historical rider action and status/custody guards. Ownership/suspension/GPS/helper dependencies are fixtures: this does not certify independent live users or physical GPS.
- 25 disposable PostgreSQL inspection/pricing/wallet regressions passed.
- 8 disposable PostgreSQL food-minimum regressions passed.
- Total in these isolated SQL suites: 53 scenarios. No live orders, balances or payments created.

## Browser tests
- Actual signed-in admin collection screen read succeeded in English 1280x1800 and Urdu 411x709.
- Intercepted kitchen writes exercised failure retention, expected-status payload, double-click lock, one RPC acceptance and readiness.
- Intercepted rider physical-pickup writes exercised handover warning, explicit swipe/keyboard confirmation and next customer-arrival action without a kitchen-ready tap.
- Isolated 26 completed-booking records exercised unpaid cash versus accrued commission, net/held fields, next-page server range/status filter, and retained last good rows on read failure.
- Re-ran existing English/Urdu fixed-price, quotation fee 300 and zero-fee booking tests: included scope, consent, failed drafts, pricing save and successful fixed navigation passed with intercepted writes.
- Screenshots reviewed. New script reported no page errors. No real financial or booking writes; standalone Google Maps/device launch and physical SMS/push were not exercised.

## Cloud readback
- Anonymous kitchen RPC execution denied; authenticated execution granted; actual function contains the physical food-handover path.
- Readback: 0 completed service bookings, 6 pending service payments, 0 recorded captured service payments and 0 service commission records. There is no real completed/collected sample to certify settlement.
- Merchant payment credentials were not present in the inspected secret-name list. TextBee key/device and OTP pepper names are present; secret presence alone is not real SMS certification.

## External dependency pending / owner decision
- Post-departure/no-work refund: awaiting answer to the policy question. Existing held funds remain unchanged; no automatic penalty or guessed worker split.
- Full service settlement, commission/payout reconciliation and worker cash/security thresholds require approved collection/dispute/refund terms and an authorized financial pilot. Existing accrued vendor payable must not be called collected funds.
- Supervisor salary and quality bonus model is agreed, but salary amounts, bonus thresholds and payout approval terms are not supplied; no fabricated payroll.
- Overlapping tank/car-wash/labour services need scope/provider review before retirement. Asif remains the previously retired test entry; no new merging or deletion.
- Merchant gateway/1Bill activation, physical TextBee/push/background GPS, independent provider/staff/customer pilot, and signed APK release require real accounts/devices/release authorization. These requirements remain tracked, not dropped.
- Older unrelated backlog remains in roadmap.md; this pass does not certify every historic request as complete.
