# Sentinel Mixnet Guardian — Pitch Script

Target ~2:30 · Actual rendered duration **2:26** (146.8 s) · English · 1280×720
Voice: local ffmpeg libflite (`slt`) in `video/pitch.mp4`; captions burned in, sentence-timed.
Numbers: README.md + `evidence/routing-report.md` + `evidence/routing-report-v0.md` + `evidence/last-run.json` (22 Dec 2026). IPs are masked (last octet) on screen; full IPs stay in the evidence report.
TTS note: the voice input spells out symbols only (eth_call→“eth call”, $445.29→“445 dollars 29”, p50→“p fifty”); narration below is the exact intended wording.

## 01 · Hook — 0:00–0:15

**On screen:** Wallet node leaking animated packets to RPC / Sourcify / Price API; IP + timing exposed badges.

**Narration:** “Your agent phones home on every check. An RPC call here, a source lookup there, a price request every few seconds. Each one tells a third party your IP address, what you are checking, and exactly when you act. For a wallet, that is not metadata. That is a map.”

## 02 · Problem — 0:15–0:35

**On screen:** Holdings / Watchlist / Timing leak cards stagger in with growing exposure bars.

**Narration:** “BNB Chain wallets and AI agents verify constantly: contract calls, source verification, token prices. By default, all of it goes over clearnet. Anyone watching the destination, or the network, can link holdings, watchlists, and timing back to you. There is no network-privacy layer by default. So we built one that cannot be bypassed.”

## 03 · Solution — 0:35–0:57

**On screen:** Architecture: Guardian -> animated Nym mix nodes -> destinations; F1-F4 chips appear.

**Narration:** “Sentinel Mixnet Guardian is a fail-closed guardian for BNB Chain wallets, built for the Nym track. Every product flow — F1 echo, F2 eth_call, F3 Sourcify, F4 price — goes through the Nym mixnet with mix-fetch. There is no clearnet code path for product flows. The only clearnet request is a labelled baseline echo, used to prove the mixnet exit IP is different.”

## 04 · Live Demo — 0:57–1:21

**On screen:** Terminal typing the real 22 Dec run lines; ALLOW stamp at the end. IPs masked in video.

**Narration:** “Here is the live run from 22 December. Baseline IP first. Then the tunnel comes up, and the exit IP is different: proof holds. F2 reads the contract name, Agent Ape Club, over BSC RPC. F3 returns Sourcify exact_match. F4 returns WBNB at $445.29. The counter that matters reads productClearnet: zero. Verdict: ALLOW.”

## 05 · Fail-Closed — 1:21–1:40

**On screen:** Tunnel snaps, red BLOCK stamp scales in, productClearnet counter pinned at 0.

**Narration:** “Now the differentiator. Break the tunnel, or let the proof time out, and the guardian BLOCKs. In our fail-closed tests, blocked attempts produced zero product clearnet requests, and the agent recovered on the next proven tunnel. Bypass is impossible by construction, not by policy, because there is simply nowhere else for the code to go.”

## 06 · Evidence — 1:40–2:01

**On screen:** Count-up 4/4, 20/20, 3/3; animated p50/p95 latency bars; byte-identical badge.

**Narration:** “The evidence is measured, not promised. Four of four flows via mixnet. Twenty of twenty stability requests: p50 0.90 seconds, p95 9.11 seconds. Three of three allowlisted gateways produced a different exit IP, and the eth_call result was byte-identical to clearnet, three of three.”

## 07 · Caveats + Close — 2:01–2:26

**On screen:** Three caveat cards, then closing tagline panel.

**Narration:** “Honest caveats. The entry gateway is pinned per session, with rotation across three gateways, so it sees our IP and timing. First requests took six to thirteen seconds; warm requests, about 0.6 to 1.1. Proof timed out once in six in the spike rerun, and the agent blocked, as designed. It is read-only: it never signs. Sentinel Mixnet Guardian: privacy you can verify, or it does not run.”

## Evidence index (every number spoken)

- 4/4 flows via mixnet, productClearnet 0, live ALLOW 22 Dec: `evidence/routing-report.md`, `evidence/last-run.json` (F2 “Agent Ape Club”, F3 exact_match, F4 WBNB $445.29).
- 20/20 stability, p50 0.90 s, p95 9.11 s; 3/3 gateways, exit IP differs, eth_call byte-identical 3/3: README measured evidence + `evidence/routing-report-v0.md`.
- Caveats: pinned entry gateway + 3-gateway rotation; first request 6–13 s, warm ~0.6–1.1 s; proof timeout 1/6 → BLOCK; read-only, never signs: README honest limitations.


> **Round-2 correction (23 Dec 2026):** the 22 Dec "ALLOW" above was
> under the old semantics where zero balance / zero logs counted as
> passes. Current semantics: empty evidence is INCONCLUSIVE, F3
> cross-validates Sourcify compilation name vs on-chain name(), F6
> queries the latest 200 blocks. Latest live verdict is INCONCLUSIVE
> (4 pass / 2 inconclusive / 0 fail); re-record narration accordingly
> before submit. Evidence: `evidence/spike-f5f7.md`,
> `evidence/gated-action-transcript.txt`.
