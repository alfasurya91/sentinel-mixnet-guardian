// Sentinel Mixnet Guardian — flow registry (single source of truth).
// Every product flow MUST go through GuardedTransport.guardedFetch().
// The only clearnet call in the codebase is the explicitly-labelled
// baseline echo-IP, used solely to prove the mixnet exit IP differs.
export const ECHO_URL = 'https://api.ipify.org?format=json';
export const BSC_RPC_URL = process.env.BSC_RPC_URL || 'https://bsc-dataseed.bnbchain.org';
export const WATCH_TARGET = process.env.WATCH_TARGET || '0x31da612e74db1751f0B474b4607493B4fa4d9bd5';
export const SOURCIFY_URL = `https://sourcify.dev/server/v2/contract/56/${WATCH_TARGET}`;
export const PRICE_URL =
  'https://api.dexscreener.com/latest/dex/pairs/bsc/0x172fcd41e0913e95784454622d1c3724f546f849'; // WBNB/USDT
export const PRICE_FALLBACK_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=binancecoin&vs_currencies=usd';

// Entry-gateway allowlist: only gateways proven in the 22 Dec 2026 spike
// (cold pipeline 3/3). Honest tradeoff: the entry gateway is pinned per
// session and therefore sees our IP + timing; the exit IPR auto-discovers
// and rotates, so destinations see the IPR IP, never ours. Rotation across
// this allowlist + setup-timeout fail-closed is the mitigation — we do
// not claim "no pinning".
export const GATEWAY_ALLOWLIST = [
  { id: '65J9UgWSxR9W3dx8nfK7HPdP4jDtKxZLAW78uv2q8sbZ', host: 'nym-exit.nl-4.silentriver.foo' },
  { id: '9Lf7mj1iHMiV72anBpJEkEaTkXLKJeHC9Ex9fV5ZJu81', host: 'nym-exit.ro-2.silentriver.foo' },
  { id: 'A66AJnqH9tDNm5BMsWP9aEGFowcMZB6aRgsU4jH37DRK', host: 'node-10.privacymeow.fyi' },
];

export const FLOWS = [
  { id: 'F1-echo', label: 'Echo IP (tunnel proof)', url: ECHO_URL },
  { id: 'F2-eth_call', label: 'BSC RPC eth_call name()', url: BSC_RPC_URL },
  { id: 'F3-sourcify', label: 'Sourcify source verification', url: SOURCIFY_URL },
  { id: 'F4-price', label: 'WBNB/USDT price (DexScreener)', url: PRICE_URL },
];
