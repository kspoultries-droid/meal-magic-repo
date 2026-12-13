# Provider cash capacity — 2026-12-13

## Delivered
- Owner-approved initial Rs 5,000 activated through the actual authenticated admin control; persisted after reload. Admin can change it with a reason and revision check.
- Admin → Partners → Services → Collection review: Provider cash control, provider identity dialog, customer custody confirmation and money actually received by EasyLife.
- Provider dashboard shows its own custody, reserved/unresolved bills, limit and capacity warning.
- Shared provider row lock and booking trigger cover insert, assignment and pending-to-confirmed acceptance. Existing work/completion and cancellation remain possible.
- Unresolved completed bills stay reserved instead of silently freeing capacity; reservations are not labelled cash debt. Customer-paid inspection credit is excluded.
- Immutable exact-once custody entries require active admin, exact remaining bill, matched pending payment and selected provider. Remittances cannot exceed custody or reuse a conflicting receipt reference.
- No payment capture, wallet debit, commission rate, payout or rider dispatch changed.

## Automated verification
- 559 Vitest tests passed across 114 suites.
- 16 isolated PostgreSQL cash tests passed: exact once, amount/inspection credit, received remittance, invalid/stale policies, active/reserved capacity, acceptance, private reads, suspended/non-admin denial, no anonymous execution, captured-payment conflict, selected-provider identity, concurrent assignment and remittance, unresolved completed bill and Rs 5,000 rule.

## Browser verification
- Actual authorized read before activation and actual Rs 5,000 save/read after reload.
- UR mobile 411px / EN desktop 1280px intercepted-write checks: invalid inputs, failed draft retention, successful policy, selected identity, blocked summary, required attestation, immediate duplicate lock, returned-row mismatch rejection, collection and remittance payloads, 26-provider pagination. Screenshots reviewed.
- Only the explicitly approved policy activation reached Cloud. No real booking or cash entries created.

## Backend verification and limits
- Policy stored Rs 5,000, revision 1; custody journal empty. RPC grants and trigger checked.
- A live collection/remittance pilot is still needed before operational cash usage; admin confirmation records custody, not bank settlement or confirmed customer payment.
- Captured-payment conflicts, refunds and payout allocation continue through separate finance review. No worker security deposit, automatic deductions or imagined revenue terms enabled.
