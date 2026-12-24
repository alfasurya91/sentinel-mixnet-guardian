# Sentinel Mixnet Guardian — Routing Report

Generated: 2026-12-24T03:14:06.616Z · Verdict: **ALLOW**

Tunnel proof: baseline IP `2a04:4e41:50:5a8c::b88d:5a8c` (source: cache) → mixnet exit IP `194.238.24.35` (proven: true, proofs this run: 3)

Product-flow coverage: 6/6 product flows via mixnet (F1 echo is the proof mechanism, not counted). Product clearnet requests: 0 (bypass detected: false; prevention: fail-closed GuardedTransport: no clearnet code path for product flows; exit-IP proof before first flow + re-proof every 3 flows (revoke on failure)).

| Flow | Transport | Mixnet success | Latency ms (min/p50/p95/max) | Blocked |
|------|-----------|----------------|------------------------------|---------|
| F1-echo (proof, not product) | mixnet (guardedFetch, fail-closed) | 3/3 | 634/816/9266/9266 (n=3) | 0 |
| F2-eth_call | mixnet (guardedFetch, fail-closed) | 1/1 | 15754/15754/15754/15754 (n=1) | 0 |
| F3-sourcify | mixnet (guardedFetch, fail-closed) | 1/1 | 6856/6856/6856/6856 (n=1) | 0 |
| F4-price | mixnet (guardedFetch, fail-closed) | 1/1 | 7926/7926/7926/7926 (n=1) | 0 |
| F5-eth_getBalance | mixnet (guardedFetch, fail-closed) | 1/1 | 760/760/760/760 (n=1) | 0 |
| F6-eth_getLogs | mixnet (guardedFetch, fail-closed) | 1/1 | 1138/1138/1138/1138 (n=1) | 0 |
| F7-eth_gasPrice | mixnet (guardedFetch, fail-closed) | 1/1 | 599/599/599/599 (n=1) | 0 |

Check outcomes: 6 pass, 0 inconclusive, 0 fail of 6. Empty evidence (zero balance F5, zero Transfer logs in the F6 window, Sourcify name cross-check mismatch F3) is INCONCLUSIVE, never a pass; verdict ALLOW requires every check to pass, and `guard` exits non-zero on INCONCLUSIVE.

- F2-eth_call: **pass**
- F3-sourcify: **pass**
- F4-price: **pass**
- F5-eth_getBalance: **pass**
- F6-eth_getLogs: **pass**
- F7-eth_gasPrice: **pass**

Honest caveats: entry gateway is selected from a 3-gateway community allowlist at setup (starting point rotates across runs) and then pinned for the session; that gateway sees our IP + timing, destinations see the exit IPR IP. Operators are not vetted by us. Per-flow routing is delegated to @nymproject/mix-fetch — what we prove is the exit IP before the first flow and re-prove it every 3 flows, revoking proof (BLOCK) if a re-echo fails or matches the baseline. First request per destination is slow (6-13 s in the 22 Dec 2026 spike; that cold tail, not the warm ~0.6-1.1 s, is what a first wallet-hook run feels). Baseline IP is cached locally for 24 h, so most runs make zero clearnet requests; a stale cache refreshes via a rotating echo provider. Proof can time out (1/6 in spike rerun) — the agent BLOCKs, never falls back to clearnet.
