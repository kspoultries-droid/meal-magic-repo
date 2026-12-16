# Dashboard access recovery — 2026-12-16

## Behavior
- Role and permission reads commit together only after every read succeeds. Each attempt has a cleaned-up 15-second timeout; at most 3 attempts per check. Overlapping checks share a promise.
- Initial read failures leave access unknown, retain the signed-in session and present a bilingual retry screen instead of releasing route guards with false roles.
- Failed background reads retain previously verified same-account roles and permissions. Successful denials still clear access.
- Account changes clear old access immediately; generation and user checks reject late responses. No browser-persisted role cache or server authorization change.

## Automated tests
590 tests across 118 suites passed, including 8 new hook regressions: first-read retry, failure/retry recovery, background retention, successful revocation, the old 8-second cutoff, bounded stalled reads, stale sign-out responses and account isolation.

## Browser verification
Actual signed-in owner account on localhost, headless Chromium:
- 5 consecutive mechanic-dashboard loads, with real role/permission reads.
- Simulated 9-second role latency: dashboard remains reachable after the old cutoff.
- All initial role reads fail: retry screen appears at the original dashboard URL, not auth. Retry restores the real dashboard; the provider availability switch confirms the dashboard has finished access/loading checks.
- All 3 background attempts fail: verified dashboard remains visible, without initial retry screen.
- 411px mobile dashboard; EN and UR retry screens and recovery verified. Screenshots inspected.
- No page exceptions. Deliberately intercepted 503 responses produce expected browser console resource errors; this is not a claim that every console message was absent.

## Backend verification
No database, booking, money, profile, permission or function writes. Existing authorized reads used for browser verification. No fresh device/SMS/Google authentication round trip was tested by this change.
