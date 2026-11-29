# Restaurant workspace simplification — 2026-11-29

## Implemented (frontend only)
- Owner dashboard opens on orders. Existing menu supports availability (including bulk) and a price-only editor; no owner add/delete, import/catalog/AI, image editing or featured-selection controls.
- Price edits retain dish identity, serving labels/IDs, group/choice identity and min/max selection rules. Base variant follows the base price; additional sizes and option price adjustments remain editable.
- Owner restaurant settings show the existing banner, scheduled hours and delivery funding/mode without editors. Temporary open/close, busy periods, acceptance-slip preference and authorized location requests remain available. Tax/NTN editing moved out of this workspace; existing values remain in billing.
- Existing admin Manage restaurant preserves banner, timings, hybrid catalog/file/scan/manual onboarding, featured selection and delivery/printing/tax settings. Real menus are not limited to catalog suggestions.
- No restaurant/menu history deleted, no owner impersonation, no SQL/RLS/function changes. UI separation is not a claim of backend permission revocation.

## Automated verification
- All 415 tests across 87 suites passed; 6 new workspace/pricing tests assert admin-context presentation, exact price-only payloads, base-variant alignment, structural preservation and invalid-price rejection.
- Latest preview build: build OK. Diff whitespace check passed.

## Authenticated browser verification
- Requester's authorized account owns restaurants and is also admin. Owner-context controls remain operational even for that account; admin tools require explicit restaurant-specific management context.
- Created one clearly named QA dish through admin UI with base Single Rs 500, Double Rs 800 and Cheese extra Rs 50. Owner-context UI saved Rs 550 / 850 / 60, read values after navigation/reload, disabled then re-enabled availability.
- Admin editor read back original dish/serving/group/choice labels and optional-one selection rule after those price changes. Photo-less featured selection remained rejected.
- Both Urdu/English at 411×709 and 1280×1800: price dialogs read persisted values; loaded settings had no removed banner/time/tax/delivery editors, no horizontal page overflow. Final screenshots captured after modal animations and settings load completed.
- Admin catalog/file controls, scheduled hours and delivery editors remain reachable. AI extraction was not called; no quota consumed.
- 11 grouped UI assertions and 4 final stable layout/readback scenarios passed, no page errors. QA dish deleted through the admin UI and its absence read back. Original menu items and prices were not changed.
- Initial script stopped on incorrect case-sensitive tab name, cleaned its QA row, then corrected full run passed. Initial animated/loading screenshots were not accepted as final layout evidence.

## Boundaries / pending
- A separate non-admin owner account was not signed in; non-admin server write authorization is not newly certified. The existing restaurant identity-trigger defect is not fixed by hiding controls and may still affect owner open/close, pause or printing-preference saves.
- Existing migration-history/security/checkout/terminal-order work remains pending under the standing migration constraint. Physical Android camera, GPS/push and thermal printer certification remain separate pending tasks.
- This is the approved platform-curated operating model, not a universal claim that international marketplaces prohibit merchant onboarding or media editing.