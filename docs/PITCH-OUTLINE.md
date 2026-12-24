# Pitch video outline (target 2–3 min, English, screen-record)

1. **Hook (0:00–0:20)** — "Your agent phones home on every check." Show a
   clearnet echo + RPC call; destination sees your real IP.
2. **Problem (0:20–0:45)** — RPC/Sourcify/price flows map holdings + timing.
   Wallets/agents have no network-privacy layer by default.
3. **Solution (0:45–1:05)** — Six product flows (F2 eth_call, F3 Sourcify,
   F4 price, F5 balance, F6 Transfer logs, F7 gas price) via Nym mixnet;
   F1 echo is proof, not product. Baseline IP cached 24 h; exit IP proven
   before flow 1 and re-proven every 3 flows. No clearnet code path.
4. **Demo (1:05–1:45)** — two live runs. 23 Dec, default target: baseline
   from cache (0 clearnet) → tunnel up → exit IP differs, proofs ×3 →
   F2/F3/F4/F7 pass, F5 zero balance + F6 zero Transfer logs →
   **INCONCLUSIVE (4P/2I/0F)**, hook refused a BSC testnet read.
   24 Dec, funded active target APEX (`WATCH_TARGET=0xC2d2…AAAA`):
   all six checks pass (F5 0.0001 BNB, F6 1 log/200 blocks),
   `productClearnet: 0` → **ALLOW (6P/0I/0F)**, hook released the
   testnet read (chainId=97, exit 0, machine-generated
   `evidence/gated-action-transcript.txt`). Empty evidence never earns
   ALLOW; conclusive evidence does.
5. **Fail-closed proof (1:45–2:15)** — kill/break the tunnel (or pre-proof
   run): guardian BLOCKs, zero clearnet requests in the log. This is the
   differentiator: bypass is impossible by construction, not by policy.
6. **Evidence (2:15–2:40)** — routing report table: 6/6 product-flow
   coverage, 20/20 stability, p50/p95, 3/3 gateway rotation,
   byte-identical eth_call, F5–F7 spike 5/5 each (n=5). Reproducible:
   clone → `npm install` → `npm test` (13/13) → `npm run demo` rewrites
   the evidence files from your own run.
7. **Caveats + close (2:40–3:00)** — pinned entry gateway + rotation,
   first-request latency, proof timeout 1/6 → BLOCK, read-only.
   "Privacy you can verify, or it doesn't run." Repo + website links.

Recording checklist: terminal font large, fresh run (not spike logs),
show `evidence/routing-report.md` at the end, no keys/funds on screen.
Never narrate the 22 Dec run as ALLOW: under current semantics it is
INCONCLUSIVE (zero balance / zero logs are empty evidence, not passes).
