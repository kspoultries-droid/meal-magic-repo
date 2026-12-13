# Post-departure inspection refund review — 2026-12-13

## Approved rule
- Verified worker fault or work not provided: the full collected inspection fee returns to the customer's EasyLife wallet.
- Customer cancellation after departure: an active admin reviews the reason and documented expense. The remainder returns to the same wallet; zero-expense cancellation also refunds fully.
- Positive customer-cancellation expense requires a private receipt/photo/PDF belonging to that cancelled booking. No guessed percentage or unsupported deduction is allowed.
- Retained expense remains in the held-funds liability account. It is not automatic worker earnings, platform revenue or payout permission; allocation requires a separate approved financial rule.

## Implementation
- Migration `0132_service_post_departure_refund_review.sql` adds immutable refund, approved-expense, reviewer, review-note and private-evidence snapshots.
- `review_service_inspection_refund` locks the booking and wallet, permits only an active admin, posts a balanced refund ledger entry and enforces one review/refund. Zero-refund decisions create no wallet or revenue entry.
- Existing pre-departure full refunds backfill their refund amount without changing any live balance. Cloud readback before implementation showed zero collected inspection bookings and zero pending post-departure reviews.
- Admin → Partners → Services → Collection review now has a bounded, exact-count review queue. Failed saves retain the note, expense and uploaded evidence; retries reuse the upload. A synchronous lock prevents duplicate requests.
- Customer tracking distinguishes pending review, partial refund, full refund and a reviewed zero-refund outcome. The booking form explains the policy before payment.

## Verification
- 549 Vitest tests in 112 suites passed, including worker-fault full refund, documented partial refund, missing evidence, invalid/blank/excess expense, valid two-decimal expense, zero-refund and held-funds presentation.
- Disposable PostgreSQL: 35 inspection/pricing scenarios passed, including exact-once concurrent reviews, partial arithmetic, zero-refund no-op, suspended/non-admin denial, direct-field denial, evidence binding and preserved pre-departure behaviour. The applied SQL was loaded verbatim.
- Existing regression suites also passed: 20 atomic restaurant/kitchen scenarios and 8 food-minimum scenarios; 63 isolated PostgreSQL scenarios total.
- Browser: 9 checks passed with the real signed-in owner read in Urdu at 411px and isolated English desktop actions at 1280px. Covered actual empty live queue, reason display, required evidence, failed-save retention, one upload on retry, partial/full/zero refund payloads, synchronous double-click lock and Urdu customer pending/partial/zero outcomes. Screenshots reviewed; all money and booking writes were intercepted.
- Cloud readback confirms the six review columns, three new financial constraints and security-definer review/evidence functions. No live booking, wallet, payment, evidence object or rate was created or changed.

## Boundaries and unrelated observation
- No real financial pilot was performed: live wallet refund, independent worker/customer/admin identities, physical departure and private-device evidence remain operationally unverified.
- Retained-expense allocation, full-service settlement/collection, worker cash/security terms and supervisor salary/bonus remain separate open work.
- The pre-existing admin `admin_daily_trend` request returned HTTP 400 during the actual admin read, before refund fixtures were installed. It is unrelated to the new review endpoints and was not changed in this scoped work. The intentional isolated review failure was the only other expected HTTP error.
