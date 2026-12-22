# Sentinel Mixnet Guardian — Routing Report

Generated: 2026-12-22T04:33:11.554Z · Verdict: **ALLOW**

Tunnel proof: clearnet baseline IP `104.29.194.191` → mixnet exit IP `85.17.239.176` (proven: true)

Network-flow coverage: 4/4 flows via mixnet. Product clearnet requests: 0 (bypass detected: false; prevention: fail-closed GuardedTransport: no clearnet code path for product flows).

| Flow | Transport | Mixnet success | Latency ms (min/p50/p95/max) | Blocked |
|------|-----------|----------------|------------------------------|---------|
| F1-echo | mixnet (guardedFetch, fail-closed) | 1/1 | 5755/5755/5755/5755 (n=1) | 0 |
| F2-eth_call | mixnet (guardedFetch, fail-closed) | 1/1 | 5873/5873/5873/5873 (n=1) | 0 |
| F3-sourcify | mixnet (guardedFetch, fail-closed) | 1/1 | 7159/7159/7159/7159 (n=1) | 0 |
| F4-price | mixnet (guardedFetch, fail-closed) | 1/1 | 5637/5637/5637/5637 (n=1) | 0 |

Honest caveats: entry gateway is pinned per session from a 3-gateway allowlist with rotation (that gateway sees our IP + timing; destinations see the exit IPR IP). First request per destination is slower (6–13 s in the 22 Dec 2026 spike); warm requests ~0.6–1.1 s. Proof can time out (1/6 in spike rerun) — the agent BLOCKs and retries the tunnel, never falls back to clearnet.
