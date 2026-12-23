#!/usr/bin/env bash
# Wallet/agent hook example: run the guardian first; only execute the
# wrapped wallet command if the verdict is ALLOW (exit 0).
#
# Usage:
#   examples/wallet-hook.sh -- cast send 0x... "transfer(address,uint256)" 0x... 100
#   examples/wallet-hook.sh -- my-agent-cli execute-plan plan.json
#
# The guardian never sees keys and never signs. It gates the action on
# network privacy: if the mixnet tunnel proof (or a continuous re-proof
# during the checks) fails, verdict is BLOCK; if evidence is empty
# (zero balance / zero logs), verdict is INCONCLUSIVE. Either way the
# wrapped command does not run — only ALLOW (exit 0) releases it. Note: this gates the *decision*; routing the wallet's
# own broadcast traffic privately is the wallet transport's job.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${1:-}" = "--" ]; then shift; fi
if [ "$#" -eq 0 ]; then
  echo "usage: $0 -- <wallet command...>" >&2; exit 2
fi
if npm run --silent guard; then
  echo "guardian ALLOW — executing: $*"
  exec "$@"
else
  echo "guardian did not ALLOW (BLOCK or INCONCLUSIVE) — wallet command NOT executed" >&2
  exit 1
fi
