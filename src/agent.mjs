// Sentinel guardian agent: verifies a BNB Chain contract before any
// wallet action, with every outbound check routed through the Nym mixnet.
// Verdict is ALLOW only if tunnel proof holds AND all checks pass;
// anything else is BLOCK. The agent never signs or sends transactions.
import { BSC_RPC_URL, SOURCIFY_URL, PRICE_URL, PRICE_FALLBACK_URL, WATCH_TARGET } from './config.mjs';

const rpcInit = (method, params) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
});

/** Decode an ABI-encoded string return (name()/symbol()). */
export function decodeAbiString(hex) {
  if (!hex || hex === '0x') return null;
  const buf = Buffer.from(hex.slice(2), 'hex');
  if (buf.length < 64) return null;
  const len = Number(BigInt('0x' + buf.subarray(32, 64).toString('hex')));
  return buf.subarray(64, 64 + len).toString('utf8');
}

export async function runGuardian(transport, { target = WATCH_TARGET } = {}) {
  const checks = [];
  const record = (id, ok, detail) => checks.push({ id, ok, detail });

  // F2 — BSC RPC eth_call name() via mixnet
  try {
    const r = await transport.guardedFetch('F2-eth_call', BSC_RPC_URL,
      rpcInit('eth_call', [{ to: target, data: '0x06fdde03' }, 'latest']));
    const name = decodeAbiString(JSON.parse(r.text).result);
    record('F2-eth_call', Boolean(name), { ms: r.ms, status: r.status, contractName: name });
  } catch (e) {
    record('F2-eth_call', false, { error: e.message });
  }

  // F3 — Sourcify source verification via mixnet
  try {
    const r = await transport.guardedFetch('F3-sourcify', SOURCIFY_URL);
    const body = JSON.parse(r.text);
    record('F3-sourcify', body.match === 'exact_match',
      { ms: r.ms, status: r.status, match: body.match ?? null });
  } catch (e) {
    record('F3-sourcify', false, { error: e.message });
  }

  // F4 — WBNB/USDT price via mixnet (DexScreener, CoinGecko fallback —
  // fallback is still mixnet-only; there is no clearnet fallback anywhere)
  try {
    let r = await transport.guardedFetch('F4-price', PRICE_URL);
    let price = JSON.parse(r.text)?.pairs?.[0]?.priceUsd;
    if (!price) {
      r = await transport.guardedFetch('F4-price-fallback', PRICE_FALLBACK_URL);
      price = JSON.parse(r.text)?.binancecoin?.usd;
    }
    record('F4-price', Number(price) > 0, { ms: r.ms, status: r.status, wbnbUsd: price ?? null });
  } catch (e) {
    record('F4-price', false, { error: e.message });
  }

  const counts = transport.counts();
  const verdict =
    transport.proven && counts.productClearnet === 0 && checks.every((c) => c.ok)
      ? 'ALLOW'
      : 'BLOCK';
  return {
    verdict,
    target,
    tunnel: {
      proven: transport.proven,
      clearnetBaselineIp: transport.clearnetBaselineIp,
      mixnetExitIp: transport.mixnetExitIp,
    },
    checks,
    counts,
    transportLog: transport.log,
  };
}
