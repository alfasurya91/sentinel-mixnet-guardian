# Wallet hook example

`wallet-hook.sh` is the integration point a wallet or agent CLI calls
before signing/broadcasting:

```bash
examples/wallet-hook.sh -- cast send 0x... "transfer(address,uint256)" 0x... 100
```

It runs `npm run guard` (tunnel proof + 6 product checks via the Nym
mixnet, continuous re-proof every 3 flows). Exit 0 (ALLOW) → the wrapped
command runs. Anything else (BLOCK) → the command never runs.

Honest scope: the guardian gates the decision and keeps its own
verification traffic off clearnet. It does not sign, hold keys, or route
the wallet's broadcast — that remains the wallet transport's job.
