# Wallet hook example

`wallet-hook.sh` is the integration point a wallet or agent CLI calls
before signing/broadcasting:

```bash
examples/wallet-hook.sh -- cast send 0x... "transfer(address,uint256)" 0x... 100
```

It runs `npm run guard` (tunnel proof + 6 product checks via the Nym
mixnet, continuous re-proof every 3 product requests). Exit 0
(ALLOW, every check conclusively passed) → the wrapped command
runs. Anything else — BLOCK (a check failed / proof failed) or
INCONCLUSIVE (empty evidence: zero balance, zero recent logs) →
the command never runs.

Gated-action example with a real BSC testnet read (chain 97):

```bash
examples/wallet-hook.sh -- node examples/testnet-read.mjs
```

Recorded evidence: `evidence/gated-action-transcript.txt` (23 Dec
2026) — verdict INCONCLUSIVE against the default watch target, hook
exit 1, testnet read correctly **not** executed. The testnet read
itself is verified working standalone.

Honest scope: the guardian gates the decision and keeps its own
verification traffic off clearnet. It does not sign, hold keys, or route
the wallet's broadcast — that remains the wallet transport's job.
