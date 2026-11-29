# Restaurant discovery and operations verification

## Delivered
- Category results show matching restaurants; category cards open complete menus rather than quick mixed-shop selections.
- Single and batch cart additions use explicit cancellation/replacement; replacement affects only its lane, mixed-shop batches are rejected, and independent shop/Bazar carts remain intact.
- Restaurant menu search, empty/error recovery, sticky category navigation, responsive two-column mobile cards, radio size selection, quantity controls, configured option checkboxes and eligible simple same-restaurant companion products.
- No invented discounts, minimum-order values or fixed customer delivery quotes. Restaurant schema has no discount/minimum-order fields; delivery fee remains checkout-authoritative. Missing dish photos are labelled rather than copied from another dish.
- Owner operating-hour inputs restored; shared owner/admin validation allows overnight schedules and retains failed drafts. Banner/menu onboarding remains admin-managed.
- Relocation requests carry explicit GPS accuracy/map link and shop-front photo through existing support tickets. Admin can read the business and prefill requested coordinates in the existing authorized relocation dialog; review still requires city/address/reason and deliberate save.
- Test-discovered delivery-map teardown/zoom animation error eliminated, and multi-role tablet navigation moved into its existing compact menu.

## Automated tests
- Final full suite: 433 tests / 93 files passed.
- Includes cart lane/selection/regression tests, overnight hours and failed-save retention, exact item/companion quantities, relocation parsing and image upload retry/failure tests.

## Authenticated browser verification
- Actual category -> Paprika full menu; burger search yielded 5 results, no-match state and clear restored 18 menu rows.
- Two actual burgers added, second restaurant batch prompted; cancel retained original cart, replacement switched restaurants, reload retained the new cart. Original account cart restored after testing; no orders/payments/dispatch created.
- Shop-front image prepared/uploaded and request inserted/read back; image HTTP 200, GPS and accuracy persisted. Admin review opened the requested coordinates in the relocation dialog. Temporary ticket and storage file removed.
- Browser GPS provider timed out even with context/CDP emulation; a page-local synthetic sensor response was used for the request test. Physical phone GPS remains unverified; this is not evidence of a real measured shop location.
- Owner hours controls visible; unchanged admin-owned hours save attempted without altering operating schedule. Non-admin owner writes cannot be claimed verified while the backend guard remains broken.
- English mobile/desktop and Urdu widths 360/390/768/1440 checked; category tabs remained below navbar, no horizontal document overflow. Latest full cart/request run and responsive run had no page errors.

## Backend verification and blocker
- Read-only inspection of migration history still returned `too many migration revisions to establish a unique applied history`.
- Read-only function inspection confirms the live identity guard still refers to NEW.category in a combined grocery-only expression although restaurants lack that field. No database/function/storage-policy changes or alternative repair route were used.
- Non-admin restaurant hours/open-close/busy saves remain dependent on the platform migration/guard repair. The UI reports refusal and retains the draft; no unsupported success claim.
- Actual relocation was not executed on a real business; authorized existing RPC retained unchanged.
- Receipt, payment, courier, checkout stock/eligibility and dispatch rules unchanged.
