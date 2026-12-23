# AGENTS.md — Sentinel Mixnet Guardian

For AI agents / judges verifying this project. No keys, no funds, read-only.

## One-command verification

```bash
npm install
npm test        # 10 offline tests: fail-closed, re-proof, baseline cache, report
npm run demo    # live: tunnel + F1 proof + F2-F7 checks + re-proof + report
```

Expected: tests 10/10 pass. Demo prints baseline IP (usually from
local cache), mixnet exit IP (must differ), F2-F7 check results,
`productClearnet: 0`, and `VERDICT: ALLOW` — or `BLOCK` if the tunnel
proof fails (by design; retry, never clearnet fallback).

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
