# Sentinel Mixnet Guardian — Pitch Script

Target ~2:30 · Actual rendered duration **2:40** (160.2 s) · English · 1280×720
Voice: local ffmpeg libflite (`slt`) in `video/pitch.mp4`; captions burned in, sentence-timed.
Numbers: README.md + `evidence/routing-report.md` + `evidence/routing-report-v0.md` + `evidence/last-run.json` + `evidence/spike-f5f7.md` + `evidence/gated-action-transcript.txt` (23 Dec 2026). IPs are masked (last octet) on screen; full IPs stay in the evidence report.
TTS note: the voice input spells out symbols only (eth_call→“eth call”, $445.29→“445 dollars 29”, p50→“p fifty”); narration below is the exact intended wording.

## 01 · Hook — 0:00–0:15

**On screen:** Wallet node leaking animated packets to RPC / Sourcify / Price API; IP + timing exposed badges.

**Narration:** “Your agent phones home on every check. An RPC call here, a source lookup there, a price request every few seconds. Each one tells a third party your IP address, what you are checking, and exactly when you act. For a wallet, that is not metadata. That is a map.”

## 02 · Problem — 0:15–0:35

**On screen:** Holdings / Watchlist / Timing leak cards stagger in with growing exposure bars.

**Narration:** “BNB Chain wallets and AI agents verify constantly: contract calls, source verification, token prices. By default, all of it goes over clearnet. Anyone watching the destination, or the network, can link holdings, watchlists, and timing back to you. There is no network-privacy layer by default. So we built one that cannot be bypassed.”

## 03 · Solution — 0:35–1:00

**On screen:** Architecture: Guardian -> animated Nym mix nodes -> destinations; F2-F7 chips appear (F1 = proof).

**Narration:** “Sentinel Mixnet Guardian is a fail-closed guardian for BNB Chain wallets, built for the Nym track. Six product flows — eth_call, Sourcify, price, balance, Transfer logs, gas price — go through the Nym mixnet with mix-fetch. F1 echo is proof, not product. There is no clearnet code path for product flows; the baseline IP is cached, and the exit IP is proven, then re-proven every three flows.”

## 04 · Live Demo — 1:00–1:28

**On screen:** Terminal typing the real 24 Dec ALLOW run lines; ALLOW stamp at the end. IPs masked in video.

**Narration:** “Two live runs. 23 December, default target: baseline from cache, exit IP proven and re-proven, name and Sourcify cross-check pass — but zero balance and zero Transfer logs. Empty evidence is INCONCLUSIVE, never a pass, and the wallet hook refused. 24 December, funded active target APEX: all six checks conclusively pass, productClearnet zero. Verdict: ALLOW — and the hook released a real BSC testnet read, chain 97, exit zero.”

## 05 · Fail-Closed — 1:28–1:47

**On screen:** Tunnel snaps, red BLOCK stamp scales in, productClearnet counter pinned at 0.

**Narration:** “Now the differentiator. Break the tunnel, or let the proof time out, and the guardian BLOCKs. In our fail-closed tests, blocked attempts produced zero product clearnet requests, and the agent recovered on the next proven tunnel. Bypass is impossible by construction, not by policy, because there is simply nowhere else for the code to go.”

## 06 · Evidence — 1:47–2:14

**On screen:** Count-up 6/6, 20/20, 3/3; animated p50/p95 latency bars; byte-identical badge.

**Narration:** “The evidence is measured, not promised, and reproducible: clone it, run the thirteen tests, run the demo, and the evidence files rewrite themselves from your run. Six of six product flows via mixnet. Twenty of twenty stability requests: p50 0.90 seconds, p95 9.11. Three of three gateways, exit IP different, eth_call byte-identical. F5 to F7 spike: five of five each.”

## 07 · Caveats + Close — 2:14–2:40

**On screen:** Three caveat cards, then closing tagline panel.

**Narration:** “Honest caveats. The entry gateway is pinned per session, with rotation across three gateways, so it sees our IP and timing. First requests took six to thirteen seconds; warm requests, about 0.6 to 1.1. Proof timed out once in six in the spike rerun, and the agent blocked, as designed. It is read-only: it never signs. Sentinel Mixnet Guardian: privacy you can verify, or it does not run.”

## Evidence index (every number spoken)

- 6/6 product flows via mixnet, productClearnet 0. Default target live INCONCLUSIVE 23 Dec (4P/2I/0F, empty F5/F6, hook refused); funded active APEX target live ALLOW 24 Dec (6P/0I/0F, F5 0.0001 BNB, F6 1 log/200 blocks): `evidence/routing-report.md`, `evidence/last-run.json`, `evidence/last-run-transcript.txt`.
- Gated hook released BSC testnet read on ALLOW (chainId=97, exit 0, executed 1), machine-generated: `evidence/gated-action-transcript.txt` via `scripts/gated-transcript.mjs`.
- F5-F7 spike n=5, 5/5 each: `evidence/spike-f5f7.md`.
- 20/20 stability, p50 0.90 s, p95 9.11 s; 3/3 gateways, exit IP differs, eth_call byte-identical 3/3: README measured evidence + `evidence/routing-report-v0.md`.
- Caveats: pinned entry gateway + 3-gateway rotation; first request 6–13 s, warm ~0.6–1.1 s; proof timeout 1/6 → BLOCK; read-only, never signs: README honest limitations.
