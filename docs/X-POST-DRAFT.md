# X post draft — READY (post at submit ~13 Jan, after video upload; do not post yet)

## Main post (≤280 chars)
Your BNB Chain agent leaks its IP on every RPC call, source check and price lookup.

Sentinel Mixnet Guardian gives product flows no clearnet code path via the @nym mixnet — exit IP proven + re-proven, BLOCK if proof fails, INCONCLUSIVE on empty evidence.

6 product flows via mixnet · 20/20 stability · 0 product clearnet.

## Thread follow-ups
1/ How it works: baseline echo (cached) → mixnet tunnel (3-gateway allowlist, pinned per session) → exit-IP proof (+ re-proof every 3 requests) → eth_call, Sourcify cross-check, price, balance, logs, gas via mixFetch. ALLOW only if every check conclusively passes; empty evidence = INCONCLUSIVE, hook refuses.

2/ Evidence, not claims: cold pipeline 3/3 gateways, eth_call byte-identical 3/3, stability 20/20, F5-F7 spike 5/5 each (p50 ~0.9-1.0s), fail-closed A/B/C pass. Default target: INCONCLUSIVE (empty evidence, hook refused). Funded active target 24 Dec: live ALLOW 6/6, hook released a BSC testnet read (exit 0).

3/ Honest caveats: entry gateway pinned per session from a 3-gateway community allowlist (unvetted operators), first request per destination 6–13s, proof can time out — then it BLOCKs and retries the tunnel. Never falls back.

4/ Built for the @BNBChain Privacy Hackathon Nym track. Code + routing report: https://github.com/alfasurya91/sentinel-mixnet-guardian · Demo: [VIDEO LINK — isi setelah upload pitch.mp4]
