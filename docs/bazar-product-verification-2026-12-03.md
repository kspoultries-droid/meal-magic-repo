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

## Follow-up completion — scheduled vouchers and live Q&A
- Voucher admin and Bazar quick-create now save optional exact local start/end minutes through existing `valid_from`/`valid_until`; no schema/function changes. Existing server `validate_voucher` already rejects future/expired/exhausted codes.
- Invalid end-before-start retains the draft. Future vouchers stay hidden in Bazar and Profile; exact Urdu-mobile and English-desktop create/readback passed. All 3 temporary voucher rows (admin, Bazar quick-create and Profile-first-sort checks) were deleted through the authorized admin UI; readback confirms none remain.
- Live Alfalah test-shop question `dc07bfb7-4cd9-4f96-96fa-6dd7ab1ae774` was posted, answered and read back. Both `product_question` and `product_answer` notifications were verified in the bell; the answer notification opened the answered product question. The permanent owner account acted as both asker and owner, so separate-account notification delivery was not tested. No runtime errors occurred.
- 13 focused promotion-window tests passed; the full regression suite then passed: 479 tests across 100 suites with 2 workers. Preview build OK and `git diff --check` clean.

## Limits / pending
- Product-level scheduled flash-sale lifecycle still awaits migration repair: grocery_products has no persisted promotion start/end fields, and the standing freeze prohibits schema/function changes. Existing vouchers have a complete schedule, but this is not represented as product-price scheduling.
- Restaurant-first-order Rs 150 subsidy and Bazar first-eligible-order Rs 150 capped delivery support await authorized quote/order/settlement enforcement and migration repair; none advertised as active. Heavy/courier/loader charges remain excluded.
- Cash coin redemption, 14-day returns, guaranteed dates and sold-percent progress require approved enforceable policies/data, not decorative UI.
