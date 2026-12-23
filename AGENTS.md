# AGENTS.md — Sentinel Mixnet Guardian

For AI agents / judges verifying this project. No keys, no funds, read-only.

## One-command verification

```bash
npm install
npm test        # 13 offline tests: fail-closed, re-proof, baseline cache,
                # inconclusive-on-empty, name cross-check, report
npm run demo    # live: tunnel + F1 proof + F2-F7 checks + re-proof + report
```

Expected: tests 13/13 pass. Demo prints baseline IP (usually from
local cache), mixnet exit IP (must differ), F2-F7 check results with
pass/fail/inconclusive status, `productClearnet: 0`, and a verdict:
`ALLOW` only if every check conclusively passes; `INCONCLUSIVE` if
evidence is empty (zero balance F5 / zero logs F6 — the default
watch target's current state); `BLOCK` on any fail or proof failure
(by design; retry, never clearnet fallback). `guard` exits 0 only
on ALLOW.

## Rules

- Product flows (F2-F7; F1 echo is proof, not product) must only ever
  go through `GuardedTransport`
  (`src/transport.mjs`). There is no clearnet code path for them;
  do not add one.
- The only clearnet request allowed is the labelled baseline echo
  when the 24h local cache is stale (providers rotate).
- Evidence in `evidence/` is generated from real runs. Never hand-edit
  numbers; regenerate with `npm run demo` / `npm run report`.
- This agent never signs or sends transactions.
