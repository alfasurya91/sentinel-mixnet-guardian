# Pitch video outline (target 2–3 min, English, screen-record)

1. **Hook (0:00–0:20)** — "Your agent phones home on every check." Show a
   clearnet echo + RPC call; destination sees your real IP.
2. **Problem (0:20–0:45)** — RPC/Sourcify/price flows map holdings + timing.
   Wallets/agents have no network-privacy layer by default.
3. **Demo (0:45–1:45)** — `npm run demo` live: baseline IP → tunnel up
   (gateway + setup ms) → exit IP differs → F2 eth_call name, F3 Sourcify
   exact_match, F4 price → counts `productClearnet: 0` → VERDICT ALLOW.
4. **Fail-closed proof (1:45–2:15)** — kill/break the tunnel (or pre-proof
   run): guardian BLOCKs, zero clearnet requests in the log. This is the
   differentiator: bypass is impossible by construction, not by policy.
5. **Evidence (2:15–2:40)** — routing report table: 4/4 coverage, 20/20
   stability, p50/p95, 3/3 gateway rotation, byte-identical eth_call.
6. **Caveats + close (2:40–3:00)** — pinned entry gateway + rotation,
   first-request latency, read-only. "Privacy you can verify, or it
   doesn't run." Repo + website links on screen.

Recording checklist: terminal font large, fresh run (not spike logs),
show `evidence/routing-report.md` at the end, no keys/funds on screen.


> **Round-2 correction (23 Dec 2026):** the 22 Dec "ALLOW" above was
> under the old semantics where zero balance / zero logs counted as
> passes. Current semantics: empty evidence is INCONCLUSIVE, F3
> cross-validates Sourcify compilation name vs on-chain name(), F6
> queries the latest 200 blocks. Latest live verdict is INCONCLUSIVE
> (4 pass / 2 inconclusive / 0 fail); re-record narration accordingly
> before submit. Evidence: `evidence/spike-f5f7.md`,
> `evidence/gated-action-transcript.txt`.
