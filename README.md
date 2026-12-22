# Sentinel Mixnet Guardian

**A fail-closed guardian agent for BNB Chain wallets: every outbound
verification flow goes through the Nym mixnet — or it doesn't go at all.**

AI agents and wallet tooling constantly phone home: RPC `eth_call`s,
source-verification lookups, price APIs. Each one leaks your IP and
timing to a third party, building a map of what you hold and when you
act. Sentinel Mixnet Guardian routes *all* of those checks through the
Nym mixnet (`@nymproject/mix-fetch`) and proves it on every run. If the
tunnel cannot be proven, the guardian **BLOCKs** — there is no clearnet
fallback code path for product flows.

Built for the BNB Chain Privacy Hackathon, Nym track
(*Network Privacy for Wallets, Apps and Agents*).

## How it works

```
baseline echo (clearnet, labelled) ──► IP_A
mixnet tunnel setup (3-gateway allowlist, rotation, setup-timeout race)
mixnet echo proof ──► IP_B ≠ IP_A ? proven : BLOCK
        │
        ├─ F1 echo IP            via mixnet
        ├─ F2 BSC RPC eth_call   via mixnet   name() on watch target
        ├─ F3 Sourcify verify    via mixnet   exact_match required
        └─ F4 WBNB/USDT price    via mixnet   DexScreener (+CoinGecko fb)
        │
verdict ALLOW only if proof holds + all checks pass + productClearnet = 0
routing report (JSON + Markdown) generated from the real run log
```

The only clearnet request in the codebase is the explicitly labelled
baseline echo, used solely to prove the mixnet exit IP differs. Every
attempt is logged with its transport; the report asserts
`productClearnetRequests: 0`.

## Run it

Requires Node ≥ 22. No keys, no funds, read-only.

```bash
npm install
npm test        # 7 offline tests: fail-closed invariants, verdict, report
npm run demo    # live: tunnel + proof + guardian checks + routing report
npm run guard   # same, exit 0 only on ALLOW (wallet-hook friendly)
npm run serve   # website stub at http://localhost:4173
```

Watch target defaults to a BSC contract on our watchlist; override with
`WATCH_TARGET=0x… BSC_RPC_URL=https://… npm run demo`.

## Measured evidence (spike, 22 Dec 2026)

From `evidence/routing-report-v0.md` (real runs, main session):

| Flow | Mixnet success | Latency ms min/p50/p95/max |
|------|----------------|----------------------------|
| F1 echo | 5/5 | 855 / 954 / 1128 / 1128 |
| F2 eth_call | 5/5 | 643 / 670 / 7488 / 7488 |
| F3 Sourcify | 5/5 | 585 / 901 / 13008 / 13008 |
| F4 price | 5/5 | 749 / 789 / 9114 / 9114 |

Cold pipeline across 3 allowlisted gateways: **3/3**, exit IP always
different from clearnet, `eth_call` result **byte-identical** to
clearnet 3/3. Stability: **20/20** requests, p50 0.90 s, p95 9.11 s.
Fail-closed A/B/C (pre-proof block, dead-endpoint block with no clearnet
retry, recovery after block): pass, `productClearnet: 0` everywhere.

## Honest limitations

- **Entry gateway pinned per session** from a 3-gateway allowlist with
  rotation: that gateway sees our IP + timing; destinations see the
  exit IPR IP. We mitigate (rotation + setup-timeout fail-closed), we
  don't claim zero pinning.
- **First request per destination is slow** (6–13 s measured); warm
  requests ~0.6–1.1 s, comparable to clearnet baseline.
- **Proof can time out** (1/6 in the spike rerun). The agent BLOCKs and
  retries the tunnel — by design, never falls back.
- Read-only verification agent: it never signs or sends transactions.
  `guard` mode is the integration point for a wallet/agent hook.
- mix-fetch does not support cookies/credentials; our flows need none.

## Links

- Repo: https://github.com/alfasurya91/sentinel-mixnet-guardian
- Website/dashboard: https://alfasurya91.github.io/sentinel-mixnet-guardian/ (GitHub Pages, `website/`)
- Pitch video: `video/pitch.mp4` in repo workspace; hosted link at submit
- X thread draft: `docs/X-POST-DRAFT.md` · Pitch script: `docs/PITCH-SCRIPT.md`

## Layout

```
src/config.mjs     flow registry + gateway allowlist
src/transport.mjs  GuardedTransport (fail-closed core)
src/agent.mjs      guardian checks + ALLOW/BLOCK verdict
src/report.mjs     routing report generator (real data only)
src/cli.mjs        demo | guard | report
test/              offline invariant tests (mock transports)
website/           static site stub (flow map + evidence)
evidence/          routing reports from real runs
docs/              X post draft, pitch outline, registration notes
```
