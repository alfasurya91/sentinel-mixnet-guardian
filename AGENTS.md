# AGENTS.md — Sentinel Mixnet Guardian

For AI agents / judges verifying this project. No keys, no funds, read-only.

## One-command verification

```bash
npm install
npm test        # 7 offline tests: fail-closed invariants, verdict, report
npm run demo    # live: mixnet tunnel + exit-IP proof + F1–F4 checks + report
```

Expected: tests 7/7 pass. Demo prints baseline IP, mixnet exit IP
(must differ), F2 eth_call result, F3 Sourcify match, F4 price,
`productClearnet: 0`, and `VERDICT: ALLOW` — or `BLOCK` if the tunnel
proof fails (by design; retry, never clearnet fallback).

## Rules

- Product flows (F1–F4) must only ever go through `GuardedTransport`
  (`src/transport.mjs`). There is no clearnet code path for them;
  do not add one.
- The only clearnet request allowed is the labelled baseline echo,
  used to prove the mixnet exit IP differs.
- Evidence in `evidence/` is generated from real runs. Never hand-edit
  numbers; regenerate with `npm run demo` / `npm run report`.
- This agent never signs or sends transactions.
