# Sentinel Mixnet Guardian — Routing Report

Generated: 2026-12-23T02:53:32.268Z · Verdict: **ALLOW**

Tunnel proof: baseline IP `104.29.200.238` (source: cache) → mixnet exit IP `209.200.246.179` (proven: true, proofs this run: 2)

Product-flow coverage: 6/6 product flows via mixnet (F1 echo is the proof mechanism, not counted). Product clearnet requests: 0 (bypass detected: false; prevention: fail-closed GuardedTransport: no clearnet code path for product flows; exit-IP proof before first flow + re-proof every 3 flows (revoke on failure)).

| Flow | Transport | Mixnet success | Latency ms (min/p50/p95/max) | Blocked |
|------|-----------|----------------|------------------------------|---------|
| F1-echo (proof, not product) | mixnet (guardedFetch, fail-closed) | 2/2 | 812/5782/5782/5782 (n=2) | 0 |
| F2-eth_call | mixnet (guardedFetch, fail-closed) | 1/1 | 5565/5565/5565/5565 (n=1) | 0 |
| F3-sourcify | mixnet (guardedFetch, fail-closed) | 1/1 | 4742/4742/4742/4742 (n=1) | 0 |
| F4-price | mixnet (guardedFetch, fail-closed) | 1/1 | 6079/6079/6079/6079 (n=1) | 0 |
| F5-eth_getBalance | mixnet (guardedFetch, fail-closed) | 1/1 | 555/555/555/555 (n=1) | 0 |
| F6-eth_getLogs | mixnet (guardedFetch, fail-closed) | 1/1 | 9534/9534/9534/9534 (n=1) | 0 |
| F7-eth_gasPrice | mixnet (guardedFetch, fail-closed) | 1/1 | 789/789/789/789 (n=1) | 0 |

Honest caveats: entry gateway is selected from a 3-gateway community allowlist at setup (starting point rotates across runs) and then pinned for the session; that gateway sees our IP + timing, destinations see the exit IPR IP. Operators are not vetted by us. Per-flow routing is delegated to @nymproject/mix-fetch — what we prove is the exit IP before the first flow and re-prove it every 3 flows, revoking proof (BLOCK) if a re-echo fails or matches the baseline. First request per destination is slow (6-13 s in the 22 Dec 2026 spike; that cold tail, not the warm ~0.6-1.1 s, is what a first wallet-hook run feels). Baseline IP is cached locally for 24 h, so most runs make zero clearnet requests; a stale cache refreshes via a rotating echo provider. Proof can time out (1/6 in spike rerun) — the agent BLOCKs, never falls back to clearnet.
