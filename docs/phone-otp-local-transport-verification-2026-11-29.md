# Phone OTP local SMS transport experiment

## Scope
- User approved a narrow function change: send the canonical Pakistani phone in local `03…` format and a plain verification message without domain/hash footer.
- No schema, database authorization, account-linking, OTP expiry or rate-limit changes.
- Prior claims that international formatting or a carrier spam filter was definitively responsible were not established by the supplied carrier error.

## Automated tests
- 15 tests passed across existing phone normalization and new transport tests.
- Covered local/short/international input mapping to the same local recipient, leading-zero OTP preservation and invalid destination/code rejection.

## Browser tests
- Real signed-out mobile authentication flow at 390 × 844: entered the approved receiving phone and requested exactly one SMS.
- Live function returned HTTP 200 with `sent: true`.
- Correct destination, OTP input and resend countdown appeared; no runtime errors or horizontal overflow. Screenshot checked.
- No mock response was used for this send. No OTP was obtained, entered or logged; account creation/sign-in was not exercised.

## Backend verification
- Function worker startup present, no local module import error in retrieved logs; preview build OK.
- Gateway acceptance does not establish delivery. The outgoing gateway payload is covered by unit tests; carrier-side payload/reception was not independently inspected.

## Pending external verification
- Actual reception and OTP sign-in require the receiving handset. A reception question was sent to the user.
- Plain SMS lacks the domain-bound footer required by browser WebOTP, so its automatic retrieval is not available with this message. Manual entry remains available; platform keyboard suggestions are device-dependent.