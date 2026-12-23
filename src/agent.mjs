// Sentinel guardian agent: verifies a BNB Chain contract before any
// wallet action. Six product flows (F2-F7), all via GuardedTransport;
// F1 echo is the tunnel proof and is not counted as a product flow.
// Verdict ALLOW only if proof holds (incl. continuous re-proof) AND all
// checks pass; anything else BLOCK. Never signs or sends transactions.
import { BSC_RPC_URL, BSC_LOGS_RPC_URL, SOURCIFY_URL, PRICE_URL, PRICE_FALLBACK_URL,
         WATCH_TARGET, TRANSFER_TOPIC } from './config.mjs';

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

const rpcResult = (text) => {
  const body = JSON.parse(text);
  if (body.error) throw new Error(`RPC error ${body.error.code}: ${body.error.message}`);
  return body.result;
};

export async function runGuardian(transport, { target = WATCH_TARGET } = {}) {
  const checks = [];
  const record = (id, ok, detail) => checks.push({ id, ok, detail });
  const rpc = (id, method, params) =>
    transport.guardedFetch(id, BSC_RPC_URL, rpcInit(method, params));

  // F2 — eth_call name()
  try {
    const r = await rpc('F2-eth_call', 'eth_call', [{ to: target, data: '0x06fdde03' }, 'latest']);
    const name = decodeAbiString(rpcResult(r.text));
    record('F2-eth_call', Boolean(name), { ms: r.ms, status: r.status, contractName: name });
  } catch (e) { record('F2-eth_call', false, { error: e.message }); }

  // F3 — Sourcify source verification
  try {
    const r = await transport.guardedFetch('F3-sourcify', SOURCIFY_URL);
    const body = JSON.parse(r.text);
    record('F3-sourcify', body.match === 'exact_match',
      { ms: r.ms, status: r.status, match: body.match ?? null });
  } catch (e) { record('F3-sourcify', false, { error: e.message }); }

  // F4 — WBNB/USDT price (DexScreener, CoinGecko fallback — fallback is
  // still mixnet-only; there is no clearnet fallback anywhere)
  try {
    let r = await transport.guardedFetch('F4-price', PRICE_URL);
    let price = JSON.parse(r.text)?.pairs?.[0]?.priceUsd;
    if (!price) {
      r = await transport.guardedFetch('F4-price-fallback', PRICE_FALLBACK_URL);
      price = JSON.parse(r.text)?.binancecoin?.usd;
    }
    record('F4-price', Number(price) > 0, { ms: r.ms, status: r.status, wbnbUsd: price ?? null });
  } catch (e) { record('F4-price', false, { error: e.message }); }

  // F5 — eth_getBalance of the watch target (pre-action balance check a
  // wallet/agent would normally leak to an RPC provider)
  try {
    const r = await rpc('F5-eth_getBalance', 'eth_getBalance', [target, 'latest']);
    const wei = BigInt(rpcResult(r.text));
    record('F5-eth_getBalance', wei >= 0n,
      { ms: r.ms, status: r.status, balanceWei: wei.toString(),
        balanceBnb: Number(wei) / 1e18 });
  } catch (e) { record('F5-eth_getBalance', false, { error: e.message }); }

  // F6 — eth_getLogs: Transfer events for the target in the latest block
  // (activity check; latest-block window keeps the public RPC happy)
  try {
    const r = await transport.guardedFetch('F6-eth_getLogs', BSC_LOGS_RPC_URL,
      rpcInit('eth_getLogs',
        [{ fromBlock: 'latest', toBlock: 'latest', address: target, topics: [TRANSFER_TOPIC] }]));
    const logs = rpcResult(r.text);
    record('F6-eth_getLogs', Array.isArray(logs),
      { ms: r.ms, status: r.status, transferLogsLatestBlock: Array.isArray(logs) ? logs.length : null });
  } catch (e) { record('F6-eth_getLogs', false, { error: e.message }); }

  // F7 — eth_gasPrice (fee check before any wallet action)
  try {
    const r = await rpc('F7-eth_gasPrice', 'eth_gasPrice', []);
    const wei = BigInt(rpcResult(r.text));
    record('F7-eth_gasPrice', wei > 0n,
      { ms: r.ms, status: r.status, gasPriceWei: wei.toString(),
        gasPriceGwei: Number(wei) / 1e9 });
  } catch (e) { record('F7-eth_gasPrice', false, { error: e.message }); }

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
      baselineSource: transport.baselineSource,
      mixnetExitIp: transport.mixnetExitIp,
      proofs: counts.proofs,
    },
    checks,
    counts,
    transportLog: transport.log,
  };
}
