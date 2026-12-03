# Bazar and product presentation verification — 2026-12-03

## Automated
- 473 tests across 100 suites passed with 2 workers; 7 promotion-window regressions cover saved expiry, no invented deadline, future and exhausted vouchers.
- Preview build OK; no database/functions/policies changed.

## Browser — actual signed-in account
- EN 412×915, UR 360×800, EN/UR 1280×1800: actual product read, cart add/increase, checkout item readback, correct store navigation, persisted wishlist, question sheet read and isolated failed-send draft retention, discount toggle, voucher sheet, no runtime errors/horizontal overflow.
- Real clothing XXL selection read back in checkout. Actual undated EASYLIFE voucher collected in UI and validated/applied by existing server function in checkout. No order submitted.
- Screenshots reviewed under /tmp/browser/bazar-polish (not repository).

## Backend read-only
- stock_qty is the actual stock column (not stock_quantity).
- product_questions has guard, quota and notification triggers; notify_shop_question targets the shop owner on insert and customer on answer.
- Existing product_public_reviews/shop_quality_score reused; seller completion percentage is not labelled on-time shipment.
- Existing store-funded policy excludes courier and larger vehicles. UI makes no guaranteed dates/returns or cash-coin claim.

## Limits / pending
- No live question/answer/notification writes performed; end-to-end delivery of a newly posted question is NOT verified. Existing public question reads and isolated failure path checked only.
- Active voucher has no expiry, so no countdown shown for it; saved-expiry helper tested, timed live campaign not available.
- Scheduled flash-sale lifecycle, restaurant-first-order Rs 150 subsidy and separate Bazar Rs 150 capped delivery support await authorized server enforcement and migration repair; none advertised as active.
- Cash coin redemption, 14-day returns, guaranteed dates and sold-percent progress require approved enforceable policies/data, not decorative UI.
