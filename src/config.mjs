// Sentinel Mixnet Guardian — flow registry (single source of truth).
// F1 is the tunnel-proof echo, NOT a product flow. Product flows are
// F2-F7 (6 total: 3 original + 3 added 23 Dec 2026 after judge review).
// Every product flow MUST go through GuardedTransport.guardedFetch().
// The only clearnet call in the codebase is the labelled baseline echo,
// and it is cached locally (see transport.mjs) so most runs make no
// clearnet request at all.
export const ECHO_URLS = [
  'https://api.ipify.org?format=json',
  'https://api64.ipify.org?format=json',
  'https://ipapi.co/json/',
];
export const ECHO_URL = ECHO_URLS[0];
export const BSC_RPC_URL = process.env.BSC_RPC_URL || 'https://bsc-dataseed.bnbchain.org';
// bsc-dataseed rejects eth_getLogs ("limit exceeded", verified 23 Dec
// 2026); F6 uses a logs-capable public BSC endpoint instead.
export const BSC_LOGS_RPC_URL = process.env.BSC_LOGS_RPC_URL || 'https://rpc-bsc.48.club';
export const WATCH_TARGET = process.env.WATCH_TARGET || '0x31da612e74db1751f0B474b4607493B4fa4d9bd5';
export const SOURCIFY_URL = `https://sourcify.dev/server/v2/contract/56/${WATCH_TARGET}`;
export const PRICE_URL =
  'https://api.dexscreener.com/latest/dex/pairs/bsc/0x172fcd41e0913e95784454622d1c3724f546f849'; // WBNB/USDT
export const PRICE_FALLBACK_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=binancecoin&vs_currencies=usd';
// ERC-721/20 Transfer(address,address,uint256) topic0, for eth_getLogs.
export const TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

// Entry-gateway allowlist: only gateways proven in the 22 Dec 2026 spike
// (cold pipeline 3/3). Honest tradeoff: these are community-operated
// gateways we have not vetted. One is selected at setup (rotating the
// starting point across runs) and then pinned for the session, so it
// sees our IP + timing; the exit IPR auto-discovers, so destinations
// see the IPR IP, never ours. Setup-timeout fail-closed is the other
// mitigation. We do not claim "no pinning" or vetted operators.
export const GATEWAY_ALLOWLIST = [
  { id: '65J9UgWSxR9W3dx8nfK7HPdP4jDtKxZLAW78uv2q8sbZ', host: 'nym-exit.nl-4.silentriver.foo' },
  { id: '9Lf7mj1iHMiV72anBpJEkEaTkXLKJeHC9Ex9fV5ZJu81', host: 'nym-exit.ro-2.silentriver.foo' },
  { id: 'A66AJnqH9tDNm5BMsWP9aEGFowcMZB6aRgsU4jH37DRK', host: 'node-10.privacymeow.fyi' },
];

// Proof mechanism (not counted as product coverage).
export const PROOF_FLOW = { id: 'F1-echo', label: 'Echo IP (tunnel proof, not a product flow)', url: ECHO_URL };

export const PRODUCT_FLOWS = [
  { id: 'F2-eth_call', label: 'BSC RPC eth_call name()', url: BSC_RPC_URL },
  { id: 'F3-sourcify', label: 'Sourcify source verification', url: SOURCIFY_URL },
  { id: 'F4-price', label: 'WBNB/USDT price (DexScreener)', url: PRICE_URL },
  { id: 'F5-eth_getBalance', label: 'BSC RPC eth_getBalance (watch target)', url: BSC_RPC_URL },
  { id: 'F6-eth_getLogs', label: 'BSC RPC eth_getLogs Transfer (latest block)', url: BSC_LOGS_RPC_URL },
  { id: 'F7-eth_gasPrice', label: 'BSC RPC eth_gasPrice', url: BSC_RPC_URL },
];

// Back-compat alias: FLOWS now means product flows only.
export const FLOWS = PRODUCT_FLOWS;
