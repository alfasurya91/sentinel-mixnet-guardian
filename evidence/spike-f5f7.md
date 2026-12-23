# Sentinel spike — F5–F7 latency evidence (warm tunnel)

Generated: 2026-12-23T07:24:20.983Z · Gateway: nym-exit.nl-4.silentriver.foo (setup 13947 ms) · Exit IP 176.97.192.38 · productClearnet: 0

Warm-tunnel repeated guardian runs (setup + initial proof once). F2-F4 n=5 evidence is the 22 Dec 2026 cold spike (evidence/routing-report-v0.md); this spike gives F5-F7 n=5 on the same terms. Check status pass/fail/inconclusive is recorded per run; empty evidence is inconclusive, not a pass.

| Flow | Mixnet success | Latency ms (min/p50/p95/max) | Blocked |
|------|---------------|------------------------------|---------|
| F2-eth_call | 5/5 | 849/1053/9492/9492 (n=5) | 0 |
| F3-sourcify | 5/5 | 815/892/7182/7182 (n=5) | 0 |
| F4-price | 5/5 | 942/1184/7082/7082 (n=5) | 0 |
| F5-eth_getBalance | 5/5 | 636/898/1113/1113 (n=5) | 0 |
| F6-eth_getLogs | 5/5 | 725/997/1212/1212 (n=5) | 0 |
| F7-eth_gasPrice | 5/5 | 879/939/1068/1068 (n=5) | 0 |

Per-run verdicts: run 1 INCONCLUSIVE (4P/2I/0F) · run 2 INCONCLUSIVE (4P/2I/0F) · run 3 INCONCLUSIVE (4P/2I/0F) · run 4 INCONCLUSIVE (4P/2I/0F) · run 5 INCONCLUSIVE (4P/2I/0F)
