# City-specific rider dispatch verification

## Scope
- Reused existing cities.auto_dispatch and admin-only cities write policy. No schema, dispatch algorithm, live city setting, fare or order changed.
- City-named confirmation before disabling/enabling; mutation checks both city ID and prior dispatch state and requires a matching returned row. Immediate lock rejects duplicate clicks. Errors retain the dialog and existing state.
- Read failures retain previous city rows. Coverage includes dispatch on/off.
- Manual assignment remains separate. The switch applies to new local food/grocery automatic offers, not home-service workers or intercity couriers. It does not cancel existing offers or assigned deliveries or immediately dispatch every waiting order.
- Removed ineffective editable offer-timeout/attempt fields: the applied dispatch function uses 45 seconds and 3 distinct riders. Retained the existing dispatch-radius control.

## Automated tests
- 554 tests / 113 suites passed, including 5 dispatch-confirmation tests: cancel/no premature write, exact city/prior-state payload, zero-row failure, duplicate click lock and non-admin UI denial.
- Latest platform build after application changes: build OK. git diff --check passed.

## Browser checks
- Actual signed-in owner reads at EN 1280x1800 and UR 411x850.
- Cancel produces no write; denied and zero-row saves retain the dialog; retry succeeds; synchronous double click generates one request; city-specific disable and enable show returned states; coverage shows dispatch status.
- PATCH requests were intercepted. Successful response/refreshed state were isolated test fixtures, not live saves. Screenshot reviewed.

## Lovable Cloud readback
- RYK: automatic, radius 5 km. Khair pur: manual, radius 15 km. Sadiq abad and Karachi: automatic, radius 15 km.
- City write policy requires admin; public reads permitted.
- Applied dispatch_next_rider reads city.auto_dispatch before creating offers, refuses already-assigned/not-ready orders and uses 45-second offers with at most 3 distinct riders.
- Live city changes, real dispatch, physical riders and independent non-admin identities were not exercised. Rollout values unchanged.