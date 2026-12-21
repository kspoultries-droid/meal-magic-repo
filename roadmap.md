# Current request — Receipt address and speed
- [x] Receipt-only compact address keeps street/house/landmark and one city; saved address/pin unchanged.
- [x] Thermal raster omits white right columns while preserving all rows, QR positions, feed and transport pacing.
- [x] 649 automated tests passed; actual receipt dialog USB actions for 58/80mm passed with intercepted hardware and full raster decoding; screenshot shows compact address.
- [ ] Physical printer speed comparison requires connected hardware.

# Current request — EasyLife premium receipts
- [x] Shared branded bill and operational kitchen/picking slip, accurate wallet/cash and courier distinctions.
- [x] Grocery/Bazar cart print controls and ration-list reference printing.
- [x] 58/80mm rendering, QR decode, automated and browser checks.
- [ ] Physical printer cut/feed verification requires connected hardware.

# Current request — Restaurant thermal printing
- [x] Android Chrome and APK share USB/Bluetooth RawBT receipt handoff and matching 58mm/80mm previews; system print is labelled separately on computers.
- [x] 625 app tests passed, including failed native handoff; 8 actual receipt-UI browser scenarios (desktop, Android Chrome, simulated native EN/UR; kitchen/bill, 58/80mm, preview/close). Native calls were intercepted; physical printing and Android Chrome external-app launch remain unverified.
- [ ] Physical printer output waits on printer model/device; no connected hardware is available in the sandbox.

# Current request — Drink labels and quantities
- [x] Editable brand/volume/pack drink drafts with blank prices, no invented stock or catalog changes; explicit free choices preserved.
- [x] Repeated add-on and companion quantities with exact totals, shared group limits and saved cart quantities; one-choice groups retain their configured quantity limit.
- [x] 619 Vitest tests passed; actual Paprika sheet/cart EN/UR mobile and EN desktop checked (two same drinks, capacity released on minus, two fries in cart). Actual editor mounted in a browser: Pepsi 375 ml Can draft, blank price and limit 2. No live menu/order writes or final order placement.

# Current request — Delivery system sync
- [x] Old Cities tab removed; adding/removing cities and the backup fee now live in City Settings, labelled as backup because rate cards price orders.
- [x] Auto rider search for grocery/Bazar/ration lists measures from the shop pin and skips riders whose recorded capacity is below the order weight (0148); food unchanged.
- [x] Other-city quotes: unlinked routes no longer match every city; linked routes apply only to loads the courier card does not cover; uncovered courier parcels need a staff quote. Admin can link a route to a city.
- [x] 14 disposable PostgreSQL scenarios (10 fail on the old rules), Vitest, real admin browser check with 0 writes, live quotes: Karachi 1 kg courier Rs 250, 40 kg needs quote, local 6.5 km Rs 148.
- [ ] No rider has a loader/pickup recorded, so orders over 20 kg wait for manual assignment. Courier company booking API and separate vehicle drivers remain external.
- [ ] No real rider offer was triggered live; the 6 existing routes stay reference-only until the owner links them to a city.

# Current request — Checkout city clarity
- [x] Destination-city picker shows only for nationwide Bazar shops (and multi-shop carts); local-only shops use their own city.
- [x] Checkout address card and saved-address list show a display-only city label; saved addresses wrap to two lines.
- [x] Far-address notice (phone over 25 km from the pin) must be answered before ordering; ordering for another place stays allowed. 616 Vitest; real checkout in a browser: local shop without picker, nationwide shop with picker, Sukkur phone held with 0 order requests, then cleared.
- [ ] The notice needs location permission already granted; without it no confirmation appears. Not run on a physical phone.

# Current request — Bazar weight and night ordering
- [x] Explicit tonnes/maunds and persisted weights stay consistent in Bazar quick-add, variant add, cart/checkout suggestions, store/detail and grocery listing paths; a bag is not assumed to be 50 kg.
- [x] Migration 0147 lets approved, unpaused Bazar cart orders be placed at night; grocery/food/ration gates and ready-only local dispatch are preserved. Default inferred product weights corrected; existing financial/order snapshots untouched.
- [x] Local quote/order processing snapshots show each shop's next scheduled opening without promising arrival; courier/intercity ignores local-hour guidance.
- [x] Checkout hides unconfirmed fee/payable/wallet amounts and names failed packages while preserving successful quotes.
- [x] 22 disposable PostgreSQL scenarios, 610 Vitest tests, 20 automated EN/UR desktop/mobile browser scenarios and clean independent review. See docs/bazar-weight-night-verification.md.
- [ ] Exact delivery ETA is intentionally not advertised: shop preparation and delivery capacity need authoritative data; physical delivery was not certified by these checks.

# Current request — Bazar distance guard
- [x] Bazar shops: local rider/loader only within the city's Bazar limit (25 km default, admin-editable); farther pins go by courier for nationwide shops and are refused for local-only shops (0146). 6 isolated SQL + 593 Vitest; live server refused the 175 km order before writing a row; real checkout showed the refusal, a nearby quote and the courier case.
- [ ] Not built: picking the city automatically from the GPS pin (cities carry no coordinates); the admin limit field was not opened in a browser.

# Current request — Shop wallet payment and services live flow
- [x] Grocery/Bazar rider-delivered cart orders take the wallet (0143, whole rupees 0144). 18 isolated SQL + 582 Vitest; live orders: grocery Rs 300 wallet + Rs 2,530 cash delivered, Bazar Rs 4,580 fully from wallet delivered with Rs 0 cash, shop rejection returned Rs 420; ledgers balanced.
- [x] Services live flow on a temporarily active Electrician category: booking, accept, on the way, inspection, Rs 1,000 quotation, customer approval, start, 6 checklist items, completion, 5/5 rating; category switched off again.
- [x] Found and fixed: city-less catalog bookings could not be accepted or assigned by any provider (0145, 3 isolated SQL tests).
- [ ] Courier parcels and ration lists stay cash; wallet there waits on courier setup.
- [x] Dashboard role-read recovery: 3 bounded 15-second attempts, retry UI for unknown initial access, same-account retention on failed refreshes and stale-account protection. 590 Vitest passed; real authenticated dashboard 5 loads, simulated 9-second reads, initial/background failures and EN/UR mobile retry recovery passed. See docs/dashboard-auth-recovery.md.
- [ ] Inspection-fee booking, admin cash custody/remittance and supervisor assignment were not run live this turn (covered by 51 isolated SQL tests only).

# Current request — Order deletion leftovers
- [x] Deleting an order or booking now removes its uncaptured payment, rider offers and staff case (0142); orders with captured money or ledger entries refuse deletion. 6 isolated SQL tests; live probe order removed with its payment and case.
- [ ] Existing leftovers from earlier deletions (15 food + 3 service payments, 11 rider offers, 22 staff cases) wait for the owner's test-data cleanup go-ahead; 7 of those payments are captured.

# Current request — Far-address notice and wallet receipt
- [x] Checkout asks for confirmation when the phone is over 25 km from the delivery pin; advisory only, no new location prompt. Vitest + browser (Sukkur shown, RYK quiet).
- [x] Admin wallet receipt image opens; neutral guidance and a reference-mismatch hint replace the red text. Browser-checked on the real pending request; approve not clicked, no money changed.

# Current request — Operations cleanup
- [x] Separate business location requests from complaints with server-filtered pages and preserved authorization, including legacy no-GPS requests.
- [x] Keep external delivery and audit records available in secondary expandable sections; rider title now identifies a report, not a hardcoded live count.
- [x] Close only the 2 exact QA relocation tickets, preserving records and business locations.
- [x] 568 tests / 115 suites passed; real authenticated EN/UR × 411/1280px complaints/location/history/dispatch/audit/rider/support checks passed. Failed ticket writes intercepted: drafts retained, no real request resolved by browser. Only 2 exact approved QA tickets closed; 7 open location requests and 2 complaints retained. No live orders, finances or pins changed.

# Current request — Small tasks before launch (APK, data cleanup, SMS, payments stay last)
- [x] Referral code remembered from any page link and claimed after any sign-in; reward now uses the account phone (0137). 6 isolated SQL tests + browser checks passed.
- [x] Password reset: form opens at once from the email link, saves under timeouts, expired link offers a new one in place. Browser-checked with intercepted saves; a real email round trip on the phone is unverified.
- [x] Free first delivery shown as free on tracking and receipts; restaurant sales keep full food value. Vitest + browser on the real subsidised order.
- [x] Profile: UID kept, referral code/copy/share and friends tracker; fingerprint hidden where unsupported.
- [x] Missed Rs 100 not credited: the owner confirmed that order was a test, so only future orders earn the reward.
- [x] Coins stay visible: the owner confirmed daily-visit coins should keep showing as before.
- [ ] Google sign-in returning to the login screen: cause not established; needs the on-phone error or a fresh recording.

# Current request — Provider cash capacity
- [x] Admin-confirmed cash custody and received-remittance journal; no automatic capture, commission or payout.
- [x] Shared serialized new-assignment/acceptance cash capacity guard; preserve ongoing work and cancellations.
- [x] Admin controls/provider summary, 559 Vitest, 16 isolated SQL and bilingual intercepted-write browser verification. See docs/service-provider-cash-verification.md.
- [x] Owner-approved Rs 5,000 activated through actual authenticated admin UI and retained after reload; no live money/booking writes.
- [ ] Independent live custody/remittance pilot requires authorized financial operations; capture/refunds/payout settlement remain separate.

# Current request — Remaining work and verification
- [x] City-specific dispatch: existing admin-only city setting verified; named confirmation, previous-state/returned-row and duplicate locks, failure retention and actual 45-second/3-rider disclosure. 554 tests and EN/UR browser cancel/failure/zero-row/disable/enable/coverage checks passed with writes intercepted; live settings unchanged. See docs/city-dispatch-verification.md.
- [x] Atomic authorized restaurant accept/readiness and physical rider pickup independent of kitchen tap; 20 isolated PostgreSQL tests and EN/UR intercepted browser actions passed; financial/location/custody guards retained.
- [x] 537 Vitest tests, 25 inspection/pricing + 8 food-minimum + 20 kitchen SQL scenarios passed; EN/UR service booking and new collection/restaurant/pickup browser flows passed. Existing navigation URL tests passed; external Maps/device launch unverified.
- [x] Read-only service collection review with server-filtered exact pagination, capture/refund evidence, held inspection and separate commission accrual. No guessed rate/deductions/salary or unreviewed retirement. Details: docs/remaining-work-verification-2026-12-13.md.
- [x] Approved post-departure inspection review: full worker-fault refund, evidence-bound customer-cancellation expense, remainder wallet refund, exact-once ledger and retained funds held. 549 Vitest, 63 isolated SQL and 9 EN/UR browser checks passed; no live money writes. Details: docs/service-post-departure-refund-verification-2026-12-13.md.
- [ ] Live payment gateway requires merchant setup; SMS/device/independent worker pilot and final signed APK require authorized operational release. Secret presence alone does not certify SMS delivery.

# Current request — Safe service pricing modes
- [x] Admin fixed/quotation choice with included scope, zero inspection for fixed services, immutable new-booking snapshots and customer consent for mode, price and scope.
- [x] Customer/provider pricing clarity, 25 isolated SQL regressions and 530 Vitest tests passed. Actual admin reads plus intercepted EN/UR mobile/desktop pricing saves and three booking modes passed; no real booking or money writes.
- [x] Asif disabled for new bookings; original row/history retained. Overlapping catalog records and poultry labour untouched.
- [x] Corrected unsupported competitor-policy claims in docs/service-audit-follow-up.md; financial splits, penalties and cash/security amounts remain unactivated.

# Current request — Service audit follow-up
- [x] Team identity, direct restore request via existing owner RPC, reason guidance and consistent access badges verified EN/UR. Restore writes were intercepted; Kashif traders remains untouched.
- [x] Department/status server filters, exact-count pagination, pending/active/history separation, scrolling tabs and bidirectional names verified; 520 tests passed.
- [x] Per-service manually editable draft fee control, default 0, active-admin RPC/guard and EN/UR failed-save retention checks.
- [x] Inspection workflow: active per-service fee control (default 0; drafts not auto-promoted), confirmed-wallet booking debit, immutable snapshot, dispatch/inspect/start gates, exact-once full pre-departure wallet refund and pending-bill credit. 17 isolated PostgreSQL and 525 Vitest tests passed; EN/UR mobile/desktop browser flows passed with intercepted writes. No live money or bookings changed.
- [x] Inspection post-departure/no-work review is active: verified worker fault refunds fully; documented customer-cancellation expense is admin-reviewed and the remainder refunded. Retained funds remain held, not declared revenue; provider/platform allocation still needs separate terms. Actual bank confirmation, live wallet debit/refund and physical departure require an authorized financial/device pilot.
- [x] Catalog review candidates and full recent discussion list recorded in docs/service-audit-follow-up.md.
- [x] Duplicate water-tank (Rs 2,000, no bookings) and car-wash (Rs 500) services disabled, not deleted; Rs 1,500 tank and Rs 800 car wash remain.
- [x] Fixed-price vs inspection/quotation controls and new-booking enforcement ready. Existing services remain quotation mode until included scope is entered by admin; no rates were invented.
- [ ] Confirmed collection vs accrued commission, provider cash/credit security and supervisor salary/quality bonus reports require approved settlement and compensation terms.
- [x] Isolated server regression of suspended/wrong-city action denial, restored checklist editing and pending/captured quotation amounts; suspended checklist configuration gap fixed.
- [ ] Independent live supervisor identities and bank/payment/device pilot remain unverified; no impersonation or real financial probes performed.

# Current request — Customer service booking clarity
- [x] Simplified customer progress, suppressed zero unpaid advance without inventing COD terms, retained operational checklists for staff/providers, and collapsed cancellation/complaint forms with configured EasyLife support.
- [x] Actual authorized water-tank booking readback plus 61 browser scenario groups passed: EN/UR at 412/1280px, 8 booking states, real advance preservation, isolated complaint/cancel/quote actions and provider/staff checklists. 515 tests/107 suites and build passed; screenshots reviewed. No live bookings, assignments or payments changed. Category-manager mappings are currently empty; operational staffing is not activated by this presentation change.

# Current request — Tracking presentation
- [x] Removed repetitive section/current-step text; shop notes describe the next action. Tracking and confirmation share persisted vehicle labels and matching icons.
- [x] Live map is gated on active local assignment. Genuine authorized Zain Furnitures loader-order read passed; 28 isolated EN/UR mobile/desktop tracking scenarios and 4 confirmation/navigation checks passed. All 510 tests / 106 suites and build passed; screenshots reviewed. No live orders, payments, dispatch or rates changed; physical driver GPS was not tested.

# Current request — Free-delivery food minimum regression
- [x] Confirmed the deployed trigger subtracts vendor-funded delivery twice; corrected only the minimum check to use the persisted fee payer. Delivery charges, checkout UI and access rules are unchanged.
- [x] Corrective function and deferred trigger verified in Cloud. 8 disposable PostgreSQL regressions passed, including the original failure, both free-delivery paths, exact minimum and below-minimum rejection; all 502 existing tests passed. No real order/payment writes; full browser checkout was not exercised.

# Current request — Five selected security findings
- [x] Revoke direct customer grocery-order inserts and public wallet-credit/rider-cash execution; canonical checkout, referral and rider summary remain privileged internal paths.
- [x] Protect subscription status, fee-paid date, monthly fee and warning fields on inserts/updates; admin and city-scoped partner staff remain authorized, owner daily open/close and ordinary edits are unchanged.
- [x] Four selected findings marked fixed. Seven disposable PostgreSQL regressions passed using the applied migration verbatim; six live anonymous/authenticated API denials and signed-in profile/home readbacks passed. 484 existing tests passed. No real orders, balances or subscriptions changed; live subscription writes were not exercised.
- [x] Fifth selected finding fixed and marked fixed: protected platform clearance, evidence-based legacy backfill, public shop/product/bestseller reads, scheduled hours and both new-order gates. Reasoned admin approval/suspension preserves owner daily availability and existing orders. 35 original shops retained; 10 isolated database tests and 484 existing tests passed. Actual EN-mobile/UR-desktop temporary-shop suspension/approval/audit, anonymous visibility, rejected checkout/ration requests and owner daily close/open passed; test shops removed, QA decision audit entries intentionally retained. Actual non-admin owner writes were tested in isolated PostgreSQL, not by impersonating a live owner. Nine other findings remain untouched; native APK was not exercised.

# Current request — Compact food home presentation
- [x] Recompose restaurant cards with a 2.1:1 photo and 3 compact information rows; preserve favourites, quick-menu and canonical menu navigation. Food-only neutral surface tokens leave other marketplaces and navigation unchanged.
- [x] Live EN/UR checks at 360, 412 and 1280px: mobile card 263–288px (412px baseline 378px), search/empty/clear, favourite toggle, quick-menu open/close and restaurant navigation passed; screenshots reviewed. 484 tests/101 suites passed; build OK. Existing RestaurantDetail React ref warnings remain outside this presentation-only request.

# SERVER-BLOCKED — do after migration-history (0113/0114) repair
- [ ] Restaurant-only new-customer first-order subsidy capped at Rs 150: authorized quote/create_order/settlement; do not advertise as active before enforcement. Bazar has separate first-eligible-order-only support capped at Rs 150, never unlimited heavy/courier delivery.
- [x] Dish photo library for owners — done without migration: 15 CDN sample photos in add/edit dish forms, name-matched first.
- [ ] Owner custom dish photo approval queue (not live until admin approves; category fallback).
- [x] Owner-editable restaurant delivery time (min–max minutes) — done without migration (existing delivery_time column).
- [ ] Restaurant logo and minimum-order fields on restaurant page.
- [ ] Owner hours save: repair guard_business_identity trigger.
- [ ] guard_phone_verified server security (profiles.phone_verified user-writable).
- [ ] Checkout active-order serialization (proven race) + rider load escalation 5→10→20→30.
- [ ] Broader terminal-state review; restaurant accept/physical pickup atomicity completed and tested in the 2026-12-13 pass.
- [ ] Service/finance RLS security fixes.
- [ ] Delivery route connector: code now uses POST GeoJSON, but the Lovable routing connector itself still answers 410 "Deprecated HeiGIT API URL" for every format; needs platform connector fix. Map keeps marker-only fallback.

# Current request — Remaining Bazar/product work
- [x] Verify live product question → owner answer → customer notification and deep link on the Alfalah test shop; QA row dc07bfb7-4cd9-4f96-96fa-6dd7ab1ae774 retained on that intentional test product. Same permanent owner account was asker/answerer; separate-account delivery not claimed.
- [x] Add exact optional voucher start/end minute scheduling in admin and Bazar quick-create, reject reversed schedules, hide future/expired/exhausted vouchers in Bazar and Profile, and delete all 3 temporary QA vouchers through authorized UI.
- [x] 479 automated tests / 100 suites passed, including 13 focused schedule/promotion tests; Urdu-mobile/English-desktop create/readback/hide/delete checks passed without runtime errors. Build OK and diff check clean.
- [ ] Product-price flash-sale scheduling and Food/Bazar first-eligible-order Rs 150 delivery support remain server-blocked by the 0113/0114 migration-history failure and standing schema/function freeze; no decorative activation.
- [ ] Cash coin redemption, 14-day returns, guaranteed dates and sold-percent progress still require approved enforceable policy/data rather than display-only claims.

# Current request — Phone account profile clarity
- [x] Hide the synthetic phone-auth email from display and updates so future OTP sign-in remains intact.
- [x] Add persistent bilingual labels, clear optional-address guidance and a read-only verified phone field.
- [x] 18 focused regressions passed; authenticated email-account and actual 03251400340 phone-account mobile dialogs, verified-phone lock, unchanged save/readback, no synthetic-email leak, overflow or runtime errors passed.

# Previous request — Simplified restaurant operations
- [x] Keep restaurant banner, featured selection, onboarding/catalog/file/scan and scheduled settings in the admin workspace.
- [x] Owner menu retains only existing-price editing and availability; preserve variants/options and daily orders, print, pauses and reports.
- [x] 415 automated tests / 87 suites, 11 authenticated UI checks and 4 stable bilingual responsive readbacks passed. QA dish created, prices/availability persisted and deleted through admin UI; server authorization unchanged. See docs/restaurant-operations-simplification-2026-11-29.md.

# Current request — Unified restaurant onboarding and management
- [x] Shared owner/admin menu tools: 100 name suggestions (no invented prices/photos), CSV/XLSX preview, single-page scanner, duplicate/serving checks and recoverable saves.
- [x] Admin restaurant settings: timings, read-only owner contact (no restaurant phone column exists), banner, delivery/printing and existing location tool; no impersonation or permission bypass.
- [x] 409 tests/86 suites passed; live admin hours/banner/quick-add/CSV/edit/star save/readbacks, photo extraction and quota retention verified. EN/UR mobile/desktop admin, XLSX preview and owner menu passed. See docs/unified-restaurant-verification-2026-11-29.md.
- [ ] Hosted restaurant identity trigger repair blocked: migration-history inspection still refuses ambiguous 0113/0114 history; no alternative SQL route.

# Roadmap — English Mode (Phase-wise Translation)

## Current request — Sequential delivery and load verification
- [x] Prepared serialized checkout correction and fail-closed race probe; isolated PostgreSQL tests reproduce the original race and verify one remaining local/bazar slot, shared-phone accounts, independent phones and terminal exclusions. Hosted migration attempt failed on 0113/0114 collision; readback confirms no server correction applied.
- [ ] Apply and verify the prepared correction on hosted canonical checkout, then distinct-rider runs at 5 → 10 → 20 → 30; blocked by migration-history collision, not test-data permission. Physical GPS/push/printer tests require devices.
- [x] User authorized writes on prelaunch test data; 2 real food/grocery COD lifecycles, 30 checkout requests, 13 same-rider assignment requests and 20 completion replays tested. See docs/delivery-write-verification-2026-11-28.md; 13 excess QA orders cancelled and QA rider offline.
- [x] 380 existing automated tests and 4 probe safety tests passed; dispatch/COD/route/receipt limitations separated in docs/delivery-load-verification-2026-11-28.md.
- [x] Authenticated mobile/desktop readbacks, actual-order bill/print handoff and route response checked; 5/10/20/30/50 concurrent reads passed without live order/presence/payment writes.
- [x] Measured read concurrency is not rider/write capacity; 2 stale delivering food orders and stale_gps route fallback recorded without modifying them.
- [ ] Full multi-rider lifecycle load escalation blocked by proven active-order-limit race (13 successes with only 1 slot); server correction waits on standing function freeze. 1 rider tested, maximum unknown. Browser arrival GPS failed; physical Android GPS, push and thermal printer require devices.


## Current request — Restaurant banner library expansion
- [x] Expand restaurant banner presets from 8 to 41 bright, category-specific options; add picker category tabs (Desi, Fast Food, Pizza, Chinese, Shawarma, Bakery, Drinks, Healthy, Fish). 380 tests and authenticated browser readbacks confirmed 40 visible options, tab filtering, and bright imagery. No records or prices changed.

## Current request — Search flow sweep
- [x] Read product/dish/service name searches, shop/catalog pickers, operational identifiers and server fallbacks; repair confirmed frontend candidate loss. 372 tests and live public/owner/admin browser readbacks passed; see docs/search-flow-sweep-2026-11-23.md.
- [x] Report bounded-search and server-freeze limitations; no orders, catalog records, settings or permissions changed.

## Current request — Partner dispatch safety and restaurant banner/camera
- [x] Sweep sibling camera, photo-evidence, terminal lifecycle and background integration paths; original-evidence camera controls and receipt retry repaired, returned food orders moved to history and courier terminal transitions blocked in UI. 366 automated tests and 14 authenticated browser scenarios passed; server limitations remain explicit in docs/dispatch-sweep-verification-2026-11-23.md.
- [x] Separate active partner jobs from searchable, paginated terminal history; confirm actions inside the app and reject obsolete/duplicate updates.
- [x] Replace grocery and food delivery prompts with recoverable in-app confirmations, preserving authorized RPCs.
- [x] Repair web camera/gallery selection and retain banner upload drafts on save failures; 362 tests and 10 authenticated browser scenarios passed (action writes isolated). See docs/dispatch-banner-verification-2026-11-23.md.
- [ ] Native camera plugin activation requires a new APK and physical Android verification; old APKs lack the plugin.
- [ ] Server terminal-state enforcement and restaurant identity-trigger repair: migration collision persists; no alternate SQL write route permitted.

## Current request — Food launch polish and Mardan Kirana operating audit
- [x] Complete actionable food discovery/presentation improvements without changing restaurant records, prices or delivery rules.
- [x] Audit stock, changing prices and ration quotations; recommend a ration-first model with optional physically reserved small catalog for a busy wholesaler.
- [x] 356 tests and 4 authenticated EN/UR mobile/desktop food search/filter/category/quick-add/cart/checkout readbacks passed. Ration shortcut opened but current account location had no eligible shops; actual ration submission/approval and physical delivery were not tested. See docs/food-launch-and-mardan-audit-2026-11-23.md.
- [ ] Free-delivery activation awaits explicit duration, funding and eligible-area terms; physical rider/device pilot remains required.

## Current request — Restaurant scanner and kitchen alerts
- [x] Add up to 5 readable menu pages to one prepared image using the unchanged scanner endpoint; retain failed drafts and prevent duplicate submissions.
- [x] Keep kitchen alerts synchronized to owner-scoped pending orders, recover missed reads on resume/polling, and preserve rows on errors.
- [x] 352 automated tests, 4 authenticated EN/UR mobile/desktop scanner/sound checks and an isolated pending-order acceptance/readback passed; Gym Bar remains empty, Paprika retains 18 items. Real scanner still returns quota 429. See docs/restaurant-scanner-alerts-2026-11-22.md.
- [ ] Scanner quota separation / server dispatch fixes remain blocked by the standing function freeze; preserve 3/day and 40-item policy, not the previously proposed 20/day.
- [ ] Closed-app sound/push, printer and physical delivery certification require real devices; previous readiness percentages were not measured.

## Current request — Remaining grocery onboarding work
- [x] Research packaging-photo/barcode sources: original pack capture/authorized brand files preferred; GS1 identity checks and Open Food Facts are references, not automatically imported licensed media. See docs/grocery-catalog-review-2026-11-22.md.
- [x] Add local barcode-photo decoding to the admin catalog editor, conflict checks and explicit save/readback; no invented evidence or auto-verification.
- [x] Add sequential review, 50-row pages over up to 5000 loaded matches, loading/error/retry states and retained failed drafts.
- [x] 332 tests and 4 authenticated EN/UR mobile/desktop checks passed with all writes isolated; production catalog unchanged, native certification still pending.
- [ ] Actual packaging/barcodes await the evidence source; atomic deduplication/product-family schema await migration repair, physical Android certification awaits a device.

## Current request — Fast grocery shop onboarding
- [x] Prepare up to 100 appropriate existing catalog items as an editable starter draft; require each shop's own prices/stock, preserve test shops and approved-photo restrictions.
- [x] Improve catalog/name/barcode lookup, portable barcode decoding and admin quality filters; never invent barcodes or verify photographs automatically.
- [x] Add CSV/XLSX import preview, duplicate prevention, stock quick editing and recoverable bulk saves; 329 unit tests and 4 authenticated EN/UR mobile/desktop browser scenarios passed. Saves/readbacks isolated in browser, not production certification. An inadvertently verified existing catalog item was restored through the authorized editor; catalog metadata timestamp changed, no net verification change. See docs/grocery-onboarding-2026-11-22.md.
- [ ] Real packaging photos/barcodes require supplied evidence; database-level atomic deduplication remains blocked by the standing migration freeze.

## Current request — Grocery launch presentation
- [x] Preserve test shops and business records; use explicitly representative category photos only when original photos are missing/broken.
- [x] Synchronize categories and eligible-store filters across products/deals; load category items without requiring prior search.
- [x] Provide a shop-first ration shortcut and in-flow help/share controls without changing approval or checkout rules.
- [x] 313 automated tests and 4 authenticated EN/UR mobile/desktop grocery category/search/product/cart/ration-form/helper checks passed; build OK. No database/ownership/order writes; physical Android and ration submission not tested. See docs/grocery-launch-presentation-2026-11-22.md.

## Current request — Ads and Urdu menu
- [x] Keep mobile role menu visible in RTL/LTR through a collision-aware portal above page content; checked before/after scrolling.
- [x] Business/item, creative/offer and placement stages; restaurant menus, grocery/Bazar inventory and services populate names, photos, prices and canonical links. Offer badges derive from prices without changing checkout prices.
- [x] Prepared 1200×600 WebP uploads, mandatory readable images, explicit failures, retained drafts/uploaded URLs and duplicate-save lock; original-image fallback in both public ad renderers.
- [x] 310 tests passed; authenticated EN/UR × mobile/desktop selection and layout checks, real future-dated upload/save/edit/readback and cleanup passed. Isolated visibility of that saved ad verified its photo and click-through without public publication. No SQL/function changes; physical Android remains unverified. See docs/ads-menu-verification-2026-11-22.md.

## Current request — Essential Operations improvements
- [x] Server-filtered bounded pages for food, grocery dispatch, photo orders and audit; Karachi date ranges and authorized cross-record search.
- [x] Preserve open details and typed notes during background refresh; show errors without silently emptying lists.
- [x] 301 automated tests passed; signed-in EN/UR mobile/desktop checks across 6 tabs, real Kffc search/readback and retained expansion, dates, empty results, audit next page and bounded network queries passed. No live order/dispatch/finance writes. See docs/operations-list-improvements-2026-11-21.md.
- [ ] Safe rider replacement remains blocked by the standing database/function freeze; no alternative write route.

## Current request — Operations safety and usability
- [x] Replace food receipt popups with closable in-app previews, including automatic acceptance previews; browser system printing only.
- [x] Remove restaurant-owner hard-delete control and request path; preserve existing open/close settings.
- [x] Compact food orders into responsive desktop columns; expose cancellation dialog and truthful delivery restrictions without changing server rules.
- [x] 296 automated tests passed; real signed-in Kffc receipt/bill previews, print-command interception and return checked in EN/UR at mobile/desktop sizes. All 6 Operations tabs opened in 4 configurations without horizontal overflow or runtime errors. Browser print output/native hardware remain unverified; no live orders or payments mutated. See docs/operations-safety-2026-11-21.md.
- [ ] Native Android printer integration / physical Back verification — requires a native integration and device; receipt view no longer attempts a popup print.
- [ ] Safe rider unassign/reassign and deletion protection at server level — blocked by standing database/function freeze and unavailable supported lifecycle action; no bypass or live order mutation.

## Current request — Low-cost rider navigation
- [x] Add API-key-free Google Maps directions to the authorized pickup/customer destination; retain in-app tracking and refresh the active order on return.
- [x] Run 291 automated regressions including stage/pin/navigation URL rules; signed-in mobile rider page checked without overflow. Session had no active order, so live navigation controls and native handoff/back navigation remain unverified. See docs/rider-navigation-2026-11-21.md.
- [ ] Verify active-order Google Maps handoff and return on Android hardware; requires an assigned order and physical device, no simulated success claimed.
- [ ] Change internal cycling routing profile only after the standing server-function freeze is lifted; car routing is not motorcycle-specific and does not guarantee main-road routes.

## Current request — Bright food photography
- [x] Replace 3 built-in rotating food visuals and 12 category photos with cohesive bright studio photography; preserve paid advertisements and restaurant photos.
- [x] Verify 15 images, 3 slide controls, all 12 category destinations and search/clear in 4 EN/UR mobile/desktop browser scenarios; 285 automated tests passed, build OK, no database changes. See docs/food-photography-2026-11-21.md.

## Current request — Safe migration-history recovery
- [x] Retry supported history inspection and compare repository metadata with read-only applied-history records; findings saved in docs/migration-history-audit-2026-11-21.md.
- [ ] Restore history through a verified supported repair plan — blocked because the inspection tool returns `too many migration revisions to establish a unique applied history` without a plan ID. Requires platform history-inspection repair; no manual journal, snapshot or database-history rewrite.

## Current request — Streamlined food and rider workflow
- [x] Combine restaurant accept/start preparation into one recoverable action; replace Send with explicit food-ready confirmation.
- [x] Add deliberate swipe confirmation for rider pickup/completion while retaining authorized arrival and cash checks.
- [x] Run 285 automated regressions, signed-in real-page reads and 4 isolated authenticated EN/UR mobile/desktop action/readback checks; no live orders, payments or dispatch writes. See docs/streamlined-food-workflow-2026-11-20.md.
- [ ] Atomic server actions / removal of remaining readiness dependencies blocked by the migration-tool failure and standing database freeze.

## Current request — Bake House food-only cleanup
- [x] Improve the existing food menu add/edit form for bakery sizes, categories and safe saves; preserve custom categories and normal restaurant options.
- [x] Run 273 automated regression tests and 4 isolated authenticated EN/UR mobile/desktop browser add/edit/readback checks with extra sizes/toppings and invalid-price rejection; no live orders or data writes.
- [x] Under the user's narrow freeze exception, suspend grocery Bake House without deletion; verify inactive state, preserved 5 products and unchanged order counts, run 273 regression tests and inspect the real public mobile detail page. See docs/bake-house-safe-suspension-2026-11-20.md.
- [ ] Food Bake House activation and unrelated-menu replacement remain blocked on safe ownership resolution and separate authorization; grocery suspension does not migrate products or hide the historical closed-store page.
- [x] Report backend read-only findings, physical delivery limits and the open phone security issue separately in docs/bake-house-food-readiness-2026-11-20.md.

## Current step — Safe dispatch interface (frontend only)
- [x] Separate persisted courier orders from local rider controls in admin dispatch; no delivery mode conversion, rates or database changes.
- [x] Make the existing manual CN dialog bilingual and truthful about pending API booking; preserve server authorization and snapshots.
- [x] Run 260 automated tests and authenticated live empty-list plus isolated EN/UR mobile/desktop save/readback browser checks; read-only backend verification and provider/hardware limits reported in docs/safe-dispatch-ui-2026-11-20.md. Phone security remains open.
- [ ] Later phases remain required: verified serviceability/rates, courier/OTP/payment architecture and activation, city settings and settlement; backend writes are blocked by the standing database freeze.

## Current request — Alfalah and nationwide launch audit
- [x] Align Alfalah test city with its existing Khairpur pin through the authorized audited relocation action; enable nationwide test shipping and set shop advance to 0.
- [x] Exercise temporary-customer checkout, actual order creation, confirmation, tracking and authorized cancellation for explicit Khairpur/RYK destinations; verify payment cancellation and run 40 delivery/cart tests.
- [x] Reproduce mismatched destination city/address and writable phone_verified; report courier booking, rates/routes, city settings, payment/OTP and launch-readiness gaps in docs/delivery-payment-otp-audit-2026-11-20.md. This request audits other gaps; it does not implement those redesigns.
- [ ] Provider/hardware end-to-end certification — requires courier/payment/SMS account configuration and actual parcels, bank remittances and Android/rider devices; source/database/browser checks are not that certification.

## Current QA sweep — Floating shopping controls
- [x] Reproduce and separate AI helper from grocery/Bazar cart; 18 cart tests and authenticated mobile/desktop EN/UR cart readback passed.
- [x] Read route registration, restaurant/product/standalone cart actions, drawer/menu overlays, navigation, sharing, APK notices and checkout/confirmation controls; no server-side layout path exists.
- [x] Separate share from AI, put Android install prompt in document flow, and move transient notifications above shopping controls.
- [x] Verified 18 assistant routes at 3 mobile/desktop EN/UR configurations, 8 hidden routes, Android download target/dismissal, share invocation, navigation hit targets, food variant add/immediate cart/readback and retail/wholesale populated/empty carts; 20 cart tests passed. Native hardware and actual APK/WhatsApp handoff were not tested; no orders or settled records changed.

## Current QA fix — Cart selection
- [x] Align floating/product checkout with selected lines, clear stale exclusions and provide empty-selection recovery; 7 regression tests and authenticated checkout/Buy now readback passed (no order placed).
- [x] Read all cart consumers (food, grocery, Bazar, standalone store, product, drawer, floating bar, suggestions, reorder, login recovery and navigation) plus current order/quote functions and courier jobs. Fixed restaurant selection badge and explicit plus-button reselect; 17 tests and authenticated food variant checkout passed. No order submitted; simple-food branch had no live fixture and was code-reviewed only.

## Current request — Bazar promotional cards
- [x] Prepare original-framing compressed uploads, retain successful uploads on save failure and expose real errors; authenticated 3600×2000 image upload/save/readback passed.
- [x] Remove automatic placeholder slides; display only complete eligible saved cards and suppress broken images.
- [x] Simplify product/shop selection, automatic details and dates; preserve existing payment state without a misleading payment toggle. 7 regression tests, actual product/shop clickthrough, mobile no-overflow and test-card deletion passed.

## Current fix — Admin reel upload
- [x] Remove upsert, use unique account-scoped paths, and report real upload errors.
- [x] 4 upload tests passed; authenticated admin upload/publish/readback and video HTTP 200 verified; disposable test reel and file removed.

## Current request — Location privacy and shopping access
- [x] Clear personal delivery locations and cart on logout/account switching.
- [x] Require sign-in before adding items; resume selection and show a quiet guest reminder.
- [x] Lock business locations for partners, preserve registration pins, and provide an admin-only relocation action; requests reuse the existing support queue.
- [x] 10 privacy/cart tests and isolated database regressions passed; authenticated cart continuation, logout, mobile reminder and admin unchanged-location save/readback verified.

## Current request — English shopping screens and home scrolling
- [x] Translate remaining food/Bazar banners, category labels and known service content without modifying vendor records.
- [x] Keep ordinary touch scrolling passive; 7 refresh tests and mobile touch scroll passed. Physical Android smoothness still needs device verification.
- [x] Check English shopping screens at mobile size and home at desktop size; no runtime errors or horizontal overflow.

## Current request — Ration photo orders
- [x] Repair customer approval and safe slip/revised-selection workflow; actual customer control and persisted readback checked.
- [x] Enforce one waiting list per customer and owner-scoped shop blocking; isolated database tests passed.
- [x] Capture saved address/pin, support 1–4 photos and readable enlarged viewing.
- [x] Compact desktop order grids and remembered A4/80mm system-print layouts.
- [x] Verify quote/revision/acceptance and delivery readiness with database tests and 15 unit tests.
- [ ] Physical A4/USB/Bluetooth output and supervised rider pickup/delivery — requires connected printers and a real rider/device; no direct Bluetooth driver or hardware result claimed.

## Current QA fix — Returned shop orders
- [x] Exclude returned-to-store orders from the existing active-order count; isolated database regression passes for both insert paths, 2-slot limit and same-phone cross-service counting.

## Current QA fix — Receipt after list acceptance
- [x] Allow the shop's first receipt attachment after acceptance without changing approved amounts, versions or delivery state; isolated regression and authenticated shop gallery upload/customer receipt readback passed.

## Current request — Grocery and Bazar orders
- [x] Disable automatic acceptance without changing payment/cancellation rules.
- [x] Correct all-unavailable item status and verify customer/shop readback.
- [x] Add and run focused regression tests (retail/wholesale authenticated checks and 8 unit tests).

## Phase 1: Customer-facing core (this turn)
- [x] Auth.tsx (login/signup) — verified: 0 Urdu strings in EN mode
- [x] Checkout.tsx
- [x] Profile.tsx (was already bilingual)
- [x] OrderTracking.tsx (was already bilingual)
- [x] MyOrders.tsx + OrderConfirmation.tsx
- [x] Navbar.tsx + Footer.tsx + BottomTabBar.tsx

## Phase 2: Shopping pages
- [x] RestaurantDetail.tsx, CategoryPage.tsx, SearchPage.tsx, Grocery.tsx, GroceryStoreDetail.tsx, ProductDetail.tsx, Wholesale.tsx — all Urdu strings wrapped in L(en, ur); typecheck + build OK
- [x] Shared components: RestaurantGrid.tsx, RestaurantCard.tsx, LocationBar.tsx, LocationPill.tsx — verified via Playwright: 0 Urdu strings on /grocery and /search in EN mode

## Phase 3: Dashboards
- [x] All dashboards + admin/rider/support/services/vendor/media/common components — verified 0 Urdu UI text in EN mode on admin, restaurant, rider, support dashboards

## Phase 4: Remaining
- [x] Partner.tsx, Services.tsx, Reels.tsx, Install.tsx, ResetPassword.tsx, StandaloneStore.tsx, CompanyInfo.tsx — source scan 2026-12-03: every Urdu UI string is wrapped in tr/L.

## Rider map, cards, shop accounts, banner (Nov 8)
- [x] Two-wheeler route, faster redraw from rider GPS, dashed last leg to exact pin
- [x] Lighter home banner shading
- [x] Shop accounts tab (sales, commission, received, remaining, bank accounts)
- [x] Bazar auto banner photos + name size/style/colour applied
- [ ] Battery product weight (shop owner must set real kg; Rs 80 came from 0.5 kg default)

## Bazar card copy (Nov 22)
- [x] "1 عدد بھی دستیاب" → "1 piece available" in both Urdu and English modes

## Current request — Restaurant discovery and daily controls
- [x] Category results open matching restaurants and their complete menus.
- [x] Protect single and batch cart additions with explicit cancel/replace; retain independent shop cart.
- [x] Improve restaurant search, sticky categories, responsive food cards and customization controls using persisted prices only.
- [x] Restore owner hours with admin control; add GPS/photo evidence and admin request-pin review using existing location actions.
- [x] Verify authenticated browser flows and automated regressions; report backend verification separately in docs/restaurant-discovery-verification-2026-11-29.md.
- [ ] Activate/verify non-admin owner setting writes — blocked by broken migration history and live guard_business_identity; no alternative database repair permitted.
- [ ] Physical phone GPS capture — requires real phone/location sensor; automated request used explicit GPS sensor emulation.

## Current request — Delivery route monitoring finding
- [x] Confirm current route request and test suggested POST endpoint: both reach deprecated provider host and return 410.
- [ ] Restore supported routing connection and verify authorized rider/customer maps — blocked by connector base URL migration and standing server-change freeze while migration history remains broken; approval plan prepared.

## Phone OTP (2026-11-29)
- [x] Phone sign-in/sign-up by SMS code, verified checkout phone
- [x] TextBee credentials connected; gateway acceptance is not carrier delivery.
- [x] User confirmed real SMS reception and phone-account sign-in; subsequent profile verification used the actual 03251400340 account.

## Current request — Narrow SMS transport experiment
- [x] User explicitly approved only phone-otp transport changes: local 03 recipient and plain SMS without domain/hash footer; no database/schema/permission changes.
- [x] 15 automated tests passed; real mobile browser send returned HTTP 200/accepted, OTP entry and resend countdown visible, no overflow/runtime errors; worker booted without module import errors. Build OK. See docs/phone-otp-local-transport-verification-2026-11-29.md.
- [ ] Receiver delivery and successful OTP sign-in await the receiving device; carrier/filter cause remains unproven. Removing the footer disables domain-bound WebOTP autofill.

## Current request — Two-line SMS transport
- [x] Match the receiver-tested layout: brand on the first line, verification text on the next; retain local recipient, random code and existing security limits.
- [x] 16 transport/phone regression tests passed; mobile phone-entry screen rendered without runtime errors; build OK. Real SMS reception and completed login are not verified.
- [x] User confirmed the application's OTP SMS now arrives on the receiving phone and phone login completed.
- SERVER-BLOCKED security: drop direct customer INSERT policies "Customers create orders" (orders), "Customers create order items" (order_items), "Customers create grocery cart orders" (grocery_cart_orders); checkout RPCs are SECURITY DEFINER so they keep working.

# Current request — Unified Bazar and product presentation
- [x] Product persistent Store/Ask/Cart/Buy controls, selected-variant cart and same-store recommendations.
- [x] Live rating/sold/stock, readable details, functional search and shared wishlist.
- [x] Bazar functional quick channels, compact cards and synchronized filters.
- [x] Actual voucher-expiry countdown and honest collection/terms; no artificial sale deadline.
- [x] 473 tests / 100 suites; 4 signed-in responsive EN/UR scenarios and real variant/collected-voucher checkout readback; read-only backend verified. See docs/bazar-product-verification-2026-12-03.md. No order submitted.
- [ ] Newly posted question → owner answer → customer notification end-to-end certification — live test writes not performed; public reads and isolated failure retention only verified.
- [ ] Scheduled flash-sale lifecycle and promotion funding enforcement — blocked by migration freeze.
- [ ] Cash coins, return guarantees and guaranteed delivery dates — blocked by absent approved/enforced policies.

## Service supervisors (P0)
- [x] Team: assign departments, warn on no department / country access / suspended
- [x] Job actions respect suspension and city scope
- [x] Quote approval updates pending payment amount
- [ ] Collection-verified commission/payout and service ledger (needs owner go-ahead)
- [ ] Salary + bonus scorecard

## Current request — Pay food orders from the wallet (2026-12-15)
- [x] Checkout option (on by default) to use the wallet balance; rest stays cash on delivery; voucher + wallet together.
- [x] Server: wallet debit after order, rider collects only the cash part, cancelled order returns the wallet part.
- [x] Tracking, confirmation and rider screens show the wallet part and the cash due.
- [x] 8 disposable-database money tests, unit tests and a signed-in browser run with order writes stubbed. No real order or wallet was touched.
- [ ] Wallet payment for Grocery/Bazar orders — separate work (partial fulfilment and advance rules differ).
- [x] Two real food orders on Cloud completed through the authenticated browser rider UI (full wallet and wallet + cash). Physical phone/GPS remains separate.

## Current request — Maximum prelaunch QA (all records are test data)
- [x] Authenticated food order: full wallet Rs 780, rider offer/pickup/arrival/delivery with cash Rs 0; balanced ledger and Rs 70 rider earning.
- [x] Authenticated food order: wallet Rs 220 + cash Rs 1,860; real rider cash journal, commission, captured payment and balanced ledger.
- [x] Restaurant cancellation without wallet; accepted-order admin cancellation returns Rs 220 once.
- [x] 578 Vitest, 99 disposable PostgreSQL and 18 probe-safety tests passed; 88 EN/UR × mobile/desktop route checks passed.
- [x] Cancelled food payment displays wallet return/no cash due; checkout/confirmation identify wallet payments. Admin trend ambiguity fixed and browser verified.
- [x] Active-order serialization applied; 30 real concurrent food checkouts returned exactly 2 successes, 28 limit rejections; both generated orders then cancelled through admin UI.
- [x] Real grocery and Bazar order checkout → stock reservation → shop acceptance/readiness → rider delivery; stock/sold counts, cash journals and ledger balance verified.
- [x] Bounded read probe: 230 requests, up to 50 simultaneous reads, 0 errors; p95 2,658 ms at 50. Not distinct-rider or maximum delivery capacity certification.
- [x] Routing provider retired its old URL; the edge function now calls the keyless OSRM instance server-side. A real food order returned a 2,741 m / 91-point line with 14 turn instructions; probe-safety tests still pass.
- [x] Cleanup inventory confirmed: keep 31 profiles, 47 roles, 8 restaurants/178 menu items, 36 shops/311 products, catalog and settings. Ledger aggregate and all transaction groups balance.
- [ ] Destructive cleanup was declined; no deletion/financial reset ran. Scope remains order/payment/rating/unneeded history only, with shop stock restoration; waits for renewed approval.
- [ ] Physical-device SMS/Google/reset email, background GPS/push, camera/printer/APK, merchant/courier and independent-worker settlement pilots require their hardware/accounts; not certified by browser simulations.
- [x] Aggregate report: docs/maximum-prelaunch-qa-2026-12-16.md.
