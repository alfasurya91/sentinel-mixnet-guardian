# X post draft — READY (post at submit ~13 Jan, after video upload; do not post yet)

## Main post (≤280 chars)
Your BNB Chain agent leaks its IP on every RPC call, source check and price lookup.

Sentinel Mixnet Guardian routes ALL of them through the @nym mixnet — and BLOCKs if the tunnel can't be proven. No clearnet fallback.

6 product flows via mixnet · 20/20 stability · 0 product clearnet.

## Thread follow-ups
1/ How it works: baseline echo → mixnet tunnel (3-gateway allowlist + rotation) → exit-IP proof (+ re-proof every 3 flows) → eth_call, Sourcify, price, balance, logs, gas — all via mixFetch. Verdict ALLOW only if proof holds and every check passes.

2/ Evidence, not claims: cold pipeline 3/3 gateways, eth_call byte-identical to clearnet 3/3, stability 20/20 (p50 0.90s), fail-closed A/B/C pass. Routing report is generated from the real run log.

3/ Honest caveats: entry gateway pinned per session from a 3-gateway community allowlist (unvetted operators), first request per destination 6–13s, proof can time out — then it BLOCKs and retries the tunnel. Never falls back.

4/ Built for the @BNBChain Privacy Hackathon Nym track. Code + routing report: https://github.com/alfasurya91/sentinel-mixnet-guardian · Demo: [VIDEO LINK — isi setelah upload pitch.mp4]
