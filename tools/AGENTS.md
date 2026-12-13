# Verification tools
- Write probes require explicit test-data authorization, canonical authenticated checkout actions and a reviewed destination manifest; preserve returned IDs for authorized cleanup and never bypass application guards.
- Store sessions and raw test results only under /tmp; repository reports contain aggregate findings, not credentials.
- Inspection regressions load the applied migrations into disposable PostgreSQL; test wallet debit/refund, exact-once reviewed post-departure refunds, evidence requirements and scoped actions without live money or bookings.
- Food minimum regressions load the historical and corrective migrations verbatim into disposable PostgreSQL and force deferred checks at commit; never create real orders for arithmetic tests. Run with `nix shell nixpkgs#postgresql -c python3 tools/test_food_minimum_postgres.py`.
- Stop load escalation when an integrity assertion fails; concurrent requests are not a count of distinct rider identities or maximum server capacity.
- Kitchen regressions run applied SQL in disposable PostgreSQL; keep sequential status guards, atomic rollback, custody and exact cash checks, without live orders.- Provider cash regressions use disposable PostgreSQL and applied migrations, including concurrent capacity/remittance races; never insert real custody or mark customer payments captured for a probe.
