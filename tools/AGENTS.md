# Verification tools
- Write probes require explicit test-data authorization, canonical authenticated checkout actions and a reviewed destination manifest; preserve returned IDs for authorized cleanup and never bypass application guards.
- Store sessions and raw test results only under /tmp; repository reports contain aggregate findings, not credentials.
- Stop load escalation when an integrity assertion fails; concurrent requests are not a count of distinct rider identities or maximum server capacity.