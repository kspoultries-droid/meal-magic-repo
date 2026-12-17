# Bazar weight and night intake verification

## Delivered behaviour
- Metric tonnes (1000 kg) and maunds (40 kg) are parsed in both client and server. Bare bags/bories are not assigned a fabricated weight.
- Existing explicit merchant weights are preserved; default/null weights with explicit size evidence are repaired. Stored historical orders, fares, wallets and financial snapshots are not recomputed.
- All touched add-to-cart paths carry mass/unit evidence: Bazar normal/variant quick-add, cart recommendations, checkout recommendations, product/store/standalone store, grocery top-selling reads.
- Approved, unpaused wholesale cart orders can be placed outside physical hours, starting pending. Grocery, food and ration-list gates remain independent.
- Server quote and saved order fee breakdown include processing availability. Local customers see the shop's own next scheduled opening and the absence of a confirmed delivery time. Courier/intercity customers do not inherit local-opening guidance.
- Existing ready-only dispatch was retained, not rebuilt. Shop acceptance and packing precede local rider allocation.
- Unconfirmed checkout fees, payable amounts and wallet summaries are withheld. A failed package is named and successful package quotes remain visible; order confirmation stays disabled until all selected packages have valid quotes.

## Automated app checks
- 610 tests across 120 suites passed, including explicit tonnes/maunds, bag ambiguity, preserved explicit weights, two shop opening times, expired snapshots, courier suppression and drawer/checkout suggestion mass retention.
- Latest platform typecheck: build OK.
- Independent review: clean, no retained findings.

## Browser checks
Python Playwright, signed-in current user, EN 1280×1800 and UR 411×778:
- 10 checkout checks: real Bazar quick-add → 1000 kg → real loader quote; real closed Sadiq shop → loader quote and 9am processing notice; held RPC → calculating/no zero fee/disabled confirmation; intercepted unavailable package → named shop/successful parcel retained; real Khairpur shop → RYK courier without local timing.
- 6 tracking checks with intercepted read fixtures: pending local snapshot, accepted order clears opening notice, courier suppresses notice.
- 4 store checks with intercepted read fixtures: standalone and shared store add preserve 1000 kg and ton unit.
- Read fixtures changed no live records. Expected 400 responses in failure simulations and pre-pin quote attempts are not successful order writes. No JavaScript page errors occurred. Relevant mobile checkout/notice screenshots were inspected.

## Backend checks
- Applied migration 0147 through the supported migration tool.
- Live product readback: both tested Sarya Grade 60 (1 Ton) products carry 1000 kg; already explicit weight preserved, default corrected.
- Real authenticated browser quotes exercised the deployed shop_delivery_quote for heavy local, closed local and nationwide courier cases.
- 22 disposable PostgreSQL tests passed using applied SQL and live checkout/dispatch snapshots: explicit weight conversions, backfill, server recheck of stale default, closed Bazar creation remains pending, suspension/approval denial, unchanged grocery/ration gates, distance limits, courier separation, and ready-only local dispatch.
- A direct read-tool RPC query was permission-refused. No privileges were widened; authenticated browser API checks provided runtime quote evidence instead.

## Limits
- No new live order, wallet debit, rider assignment or delivery was performed. Create-order and dispatch lifecycle assertions ran in disposable PostgreSQL.
- These checks are not physical driver/courier delivery certification.
- Exact arrival windows are not invented from shop opening hours. Reliable ETA needs authoritative packing and dispatch capacity; courier delivery dates need confirmed shipment information.
