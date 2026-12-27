# Sentinel Mixnet Guardian

**A fail-closed guardian agent for BNB Chain wallets: product flows have
no clearnet code path, and the mixnet tunnel's exit IP is proven
different from baseline before the first flow — and re-proven every
3 flows, or the guardian BLOCKs.**

AI agents and wallet tooling constantly phone home: RPC calls,
source-verification lookups, price APIs. Each one leaks your IP and
timing to a third party. Sentinel routes its six verification flows
through the Nym mixnet (`@nymproject/mix-fetch`) via a fail-closed
transport. Precise guarantee: if tunnel proof fails, times out, or a
re-proof fails mid-run, flows are BLOCKed — there is no clearnet
fallback code path for product flows. Per-flow routing is delegated to
mix-fetch; what we prove is the exit IP, before flow 1 and again every
3 flows (revoking proof on failure). We do not claim per-request proof.

Built for the BNB Chain Privacy Hackathon, Nym track
(*Network Privacy for Wallets, Apps and Agents*).

## How it works

```
baseline IP (local cache 24h; clearnet echo only when stale, providers rotate)
mixnet tunnel setup (one gateway selected from 3-gateway allowlist at
  setup — starting point rotates across runs — then pinned per session)
F1 echo proof ──► exit IP ≠ baseline ? proven : BLOCK   (proof, not a product flow)
        │  6 product flows, all via guardedFetch (mixnet only):
        ├─ F2 BSC RPC eth_call      name() on watch target
        ├─ F3 Sourcify verify       exact_match + address/chain identity
        │                             + compilation name cross-checked vs F2 name()
        ├─ F4 WBNB/USDT price       DexScreener (+CoinGecko fallback, still mixnet)
        ├─ F5 BSC RPC eth_getBalance  watch target balance
        ├─ F6 BSC RPC eth_getLogs     Transfer logs, latest 200 blocks
        └─ F7 BSC RPC eth_gasPrice    fee check
        └─ F1 re-proof echo every 3 product requests (failure ⇒ revoke + BLOCK)
verdict: ALLOW only if proof holds + all 6 checks conclusively pass
         + productClearnet = 0. Empty evidence is INCONCLUSIVE, never
         a pass (see below); any fail ⇒ BLOCK. guard exits 0 only on ALLOW.
routing report (JSON + Markdown) + transcript generated from the real run log
```

**Empty evidence never earns ALLOW.** Check statuses are
pass / fail / inconclusive. A zero balance (F5) or zero Transfer logs
in the 200-block window (F6) proves the RPC answered, not that the
target was verified — both are **inconclusive**, and the verdict is
INCONCLUSIVE (guard exits non-zero, wallet hook refuses). F3
cross-validates three ways: Sourcify `exact_match`, response identity
(this address, chain 56), and compilation name vs the on-chain
`name()` from F2 (normalized: "AgentApeClub" ≡ "Agent Ape Club"); a
name mismatch is inconclusive, since a contract class name can
legitimately differ from its token name.

Most runs make **zero clearnet requests**: the baseline IP is cached
locally for 24 h (`.cache/`, gitignored). Only a stale/absent cache
triggers one labelled clearnet echo, rotating across echo providers.

## Run it

Requires Node ≥ 22. No keys, no funds, read-only.

```bash
npm install
npm test        # 13 offline tests: fail-closed, re-proof, baseline cache,
                # inconclusive-on-empty, name cross-check, report
npm run demo    # live: tunnel + proof + 6 checks + routing report + transcript
npm run guard   # same, exit 0 only on ALLOW (wallet-hook friendly)
npm run serve   # website stub at http://localhost:4173
examples/wallet-hook.sh -- <wallet command...>   # gate a wallet command on ALLOW
examples/wallet-hook.sh -- node examples/testnet-read.mjs  # gated BSC testnet read
node scripts/spike.mjs 5   # warm-tunnel spike: F5-F7 n=5 latency evidence
```

Watch target defaults to a BSC contract on our watchlist; override with
`WATCH_TARGET=0x… BSC_RPC_URL=https://… npm run demo`.

## Measured evidence

Spike, 22 Dec 2026 (`evidence/routing-report-v0.md`, n=5, original
3 product flows + proof echo):

| Flow | Mixnet success | Latency ms min/p50/p95/max |
|------|----------------|----------------------------|
| F1 echo (proof) | 5/5 | 855 / 954 / 1128 / 1128 |
| F2 eth_call | 5/5 | 643 / 670 / 7488 / 7488 |
| F3 Sourcify | 5/5 | 585 / 901 / 13008 / 13008 |
| F4 price | 5/5 | 749 / 789 / 9114 / 9114 |

Cold pipeline across 3 allowlisted gateways: **3/3**, exit IP always
different from clearnet, `eth_call` result **byte-identical** to
clearnet 3/3. Stability: **20/20** requests, p50 0.90 s, p95 9.11 s.
Fail-closed A/B/C: pass, `productClearnet: 0` everywhere.

F5–F7 spike, 23 Dec 2026 (`evidence/spike-f5f7.md`, warm tunnel,
5 guardian runs): F5 5/5 p50 898 ms, F6 5/5 p50 997 ms, F7 5/5
p50 939 ms, `productClearnet: 0`. Every run verdict INCONCLUSIVE
(4 pass / 2 inconclusive / 0 fail): the watch target holds 0 BNB and
had 0 Transfer logs in the 200-block window, so F5/F6 correctly
refuse to pass on empty evidence.

Latest live run: `evidence/routing-report.md` +
`evidence/last-run.json` + `evidence/last-run-transcript.txt`
(24 Dec 2026, funded active target APEX
`0xC2d2DfBf9A7F27138Ee32b9a4C17a2E5233aAAAA` via `WATCH_TARGET`:
**verdict ALLOW, 6 pass / 0 inconclusive / 0 fail** — F3 exact_match
+ name cross-check pass, F5 balance 0.0001 BNB, F6 1 Transfer log in
the 200-block window, proofs ×3, `productClearnet: 0`).
Gated-action evidence: `evidence/gated-action-transcript.txt`,
machine-generated by `scripts/gated-transcript.mjs` (harness-computed
footer, never hand-edited) — the wallet hook wrapping a real BSC
testnet read, **released** on ALLOW (exit 0, `chainId=97` read
executed). The same hook correctly **refused** on the default
target's INCONCLUSIVE verdict 23 Dec (exit 1, command never ran).
Regenerate with `npm run demo` /
`WATCH_TARGET=0x… node scripts/gated-transcript.mjs`. Note: F6
activity windows decay; re-running a funded target after its logs
age out of the 200-block window verdicts INCONCLUSIVE again — that
is the semantics working, not a regression.

## Honest limitations

- **Entry gateway pinned per session**, selected at setup from a
  3-gateway community allowlist (starting point rotates across runs;
  there is no mid-session rotation). That gateway sees our IP + timing;
  destinations see the exit IPR IP. **Operators are not vetted by us** —
  `silentriver.foo` / `privacymeow.fyi` are community nodes.
- **Proof scope**: exit IP is proven before the first flow and
  re-proven every 3 flows. Between proofs, per-flow routing trusts
  `@nymproject/mix-fetch`; a misrouting dependency would not be caught
  until the next re-proof (and only if it changes the echo exit IP).
- **Cold latency is the headline**: first request per destination took
  6–13 s in the spike — that is what a first wallet-hook run feels.
  Warm requests were ~0.6–1.1 s.
- **Proof can time out** (1/6 in the spike rerun). The agent BLOCKs —
  by design, never falls back to clearnet.
- Read-only verification agent: it never signs or sends transactions.
  `guard` mode + `examples/wallet-hook.sh` gate a wallet command on
  ALLOW; routing the wallet's own broadcast is the wallet's job.
- **The default watch target currently verdicts INCONCLUSIVE**, not
  ALLOW: 0 BNB balance + 0 recent Transfer logs. That is the
  non-vacuous semantics working as designed. Live ALLOW was
  demonstrated 24 Dec 2026 against a funded, active target (APEX,
  above) including the hook releasing a testnet read; it is not
  claimed for the default target.
- mix-fetch does not support cookies/credentials; our flows need none.

## Links

- Repo: https://github.com/alfasurya91/sentinel-mixnet-guardian
- Dashboard: https://alfasurya91.github.io/sentinel-mixnet-guardian/
- Pitch video (160s): https://github.com/alfasurya91/sentinel-mixnet-guardian/releases/download/pitch-v1/pitch.mp4
  (release page: https://github.com/alfasurya91/sentinel-mixnet-guardian/releases/tag/pitch-v1;
  rendered by `video/build_pitch.py` in repo)
- X thread draft: `docs/X-POST-DRAFT.md` · Pitch script: `docs/PITCH-SCRIPT.md`

## Layout

```
src/config.mjs     flow registry (F1 proof + F2–F7 product) + gateway allowlist
src/transport.mjs  GuardedTransport (fail-closed, baseline cache, re-proof)
src/agent.mjs      6 guardian checks (pass/fail/inconclusive) + verdict
src/setup.mjs      gateway selection + baseline cache (cli + spike)
src/report.mjs     routing report generator (real data only)
src/cli.mjs        demo | guard | report
examples/          wallet-hook.sh gate + testnet-read.mjs gated action
scripts/gated-transcript.mjs  machine-generates gated-action evidence
scripts/spike.mjs  warm-tunnel n=5 spike for F5-F7 latency evidence
test/              offline invariant tests (mock transports)
website/ docs/     dashboard (docs/index.html is the Pages copy)
evidence/          routing reports, last run + transcript from real runs
```
