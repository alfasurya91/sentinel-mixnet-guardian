#!/usr/bin/env bash
# One-command demo: install (if needed) → offline tests → live guardian run.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d node_modules ] || npm install
npm test
npm run demo
echo
echo "Routing report:"
cat evidence/routing-report.md
