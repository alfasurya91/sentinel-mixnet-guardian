// Sentinel guardian agent: verifies a BNB Chain contract before any
// wallet action. Six product flows (F2-F7), all via GuardedTransport;
// F1 echo is the tunnel proof and is not counted as a product flow.
//
// Check statuses are pass | fail | inconclusive. Empty evidence is
// INCONCLUSIVE, never a pass: a zero balance (F5) or zero Transfer
// logs in the window (F6) proves the RPC answered, not that the
// target was verified. Verdict:
//   BLOCK        proof failed/revoked, productClearnet > 0, or any fail
//   INCONCLUSIVE no fail, but at least one check inconclusive
//   ALLOW        proof holds and every check conclusively passes
// `guard` exits 0 only on ALLOW, so inconclusive evidence never
// releases a wallet action. Never signs or sends transactions.
import { BSC_RPC_URL, BSC_LOGS_RPC_URL, PRICE_URL, PRICE_FALLBACK_URL,
         WATCH_TARGET, TRANSFER_TOPIC, LOG_WINDOW_BLOCKS, sourcifyUrl } from './config.mjs';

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

/** Normalize a contract/token name for cross-source comparison:
 *  "Agent Ape Club" (on-chain name()) vs "AgentApeClub" (Sourcify
 *  compilation name) must compare equal; punctuation/case/spacing
 *  are not identity. */
export const normalizeName = (s) =>
  typeof s === 'string' ? s.toLowerCase().replace(/[^a-z0-9]/g, '') : '';

const rpcResult = (text) => {
  const body = JSON.parse(text);
  if (body.error) throw new Error(`RPC error ${body.error.code}: ${body.error.message}`);
  return body.result;
};

export async function runGuardian(transport, { target = WATCH_TARGET } = {}) {
  const checks = [];
  const record = (id, status, detail) =>
    checks.push({ id, status, ok: status === 'pass', detail });
  const rpc = (id, method, params) =>
    transport.guardedFetch(id, BSC_RPC_URL, rpcInit(method, params));

  // F2 — eth_call name()
  let onchainName = null;
  try {
    const r = await rpc('F2-eth_call', 'eth_call', [{ to: target, data: '0x06fdde03' }, 'latest']);
    onchainName = decodeAbiString(rpcResult(r.text));
    record('F2-eth_call', onchainName ? 'pass' : 'fail',
      { ms: r.ms, status: r.status, contractName: onchainName });
  } catch (e) { record('F2-eth_call', 'fail', { error: e.message }); }

  // F3 — Sourcify source verification, cross-validated against F2:
  // exact_match alone only says *some* source matches the bytecode at
  // *some* address. We also require the response to be for this
  // target on chain 56, and the Sourcify compilation name to match
  // the on-chain name() (normalized). A name mismatch is
  // INCONCLUSIVE, not fail: a contract class name legitimately
  // differs from its token name for some contracts, so mismatch is
  // weak evidence, not proof of a wrong target. Identity mismatch
  // (wrong address/chain) or non-exact match is a fail.
  try {
    const r = await transport.guardedFetch('F3-sourcify', sourcifyUrl(target));
    const body = JSON.parse(r.text);
    const sourcifyName = body.compilation?.name ?? null;
    const identityOk =
      String(body.address || '').toLowerCase() === target.toLowerCase() &&
      String(body.chainId) === '56';
    const nameCrossCheck =
      onchainName && sourcifyName
        ? (normalizeName(onchainName) === normalizeName(sourcifyName) ? 'pass' : 'mismatch')
        : 'unavailable';
    const status =
      body.match !== 'exact_match' || !identityOk ? 'fail'
      : nameCrossCheck === 'pass' ? 'pass'
      : 'inconclusive';
    record('F3-sourcify', status, {
      ms: r.ms, status: r.status, match: body.match ?? null,
      sourcifyName, onchainName, nameCrossCheck, identityOk,
      ...(status === 'inconclusive'
        ? { reason: `name cross-check ${nameCrossCheck}: on-chain "${onchainName}" vs Sourcify compilation "${sourcifyName}"` }
        : {}),
    });
  } catch (e) { record('F3-sourcify', 'fail', { error: e.message }); }

  // F4 — WBNB/USDT price (DexScreener, CoinGecko fallback — fallback is
  // still mixnet-only; there is no clearnet fallback anywhere)
  try {
    let r = await transport.guardedFetch('F4-price', PRICE_URL);
    let price = JSON.parse(r.text)?.pairs?.[0]?.priceUsd;
    if (!price) {
      r = await transport.guardedFetch('F4-price-fallback', PRICE_FALLBACK_URL);
      price = JSON.parse(r.text)?.binancecoin?.usd;
    }
    record('F4-price', Number(price) > 0 ? 'pass' : 'fail',
      { ms: r.ms, status: r.status, wbnbUsd: price ?? null });
  } catch (e) { record('F4-price', 'fail', { error: e.message }); }

  // F5 — eth_getBalance of the watch target (pre-action balance check a
  // wallet/agent would normally leak to an RPC provider). A zero
  // balance is INCONCLUSIVE: it is the expected state for e.g. an NFT
  // contract that sweeps proceeds, so it verifies nothing about the
  // target. It is not counted as a pass.
  try {
    const r = await rpc('F5-eth_getBalance', 'eth_getBalance', [target, 'latest']);
    const wei = BigInt(rpcResult(r.text));
    record('F5-eth_getBalance', wei > 0n ? 'pass' : 'inconclusive', {
      ms: r.ms, status: r.status, balanceWei: wei.toString(),
      balanceBnb: Number(wei) / 1e18,
      ...(wei === 0n ? { reason: 'zero balance: empty evidence, not a pass' } : {}),
    });
  } catch (e) { record('F5-eth_getBalance', 'fail', { error: e.message }); }

  // F6 — eth_getLogs: Transfer events for the target over the latest
  // LOG_WINDOW_BLOCKS blocks (activity check). The logs endpoint
  // serves only the latest 250 blocks, so the window is anchored with
  // an eth_blockNumber call first (same flow, also via mixnet). Zero
  // logs in the window is INCONCLUSIVE (weak evidence), not a pass.
  try {
    const rb = await transport.guardedFetch('F6-blockNumber', BSC_LOGS_RPC_URL,
      rpcInit('eth_blockNumber', []));
    const latest = Number(BigInt(rpcResult(rb.text)));
    const fromBlock = Math.max(0, latest - LOG_WINDOW_BLOCKS + 1);
    const r = await transport.guardedFetch('F6-eth_getLogs', BSC_LOGS_RPC_URL,
      rpcInit('eth_getLogs',
        [{ fromBlock: '0x' + fromBlock.toString(16), toBlock: '0x' + latest.toString(16),
           address: target, topics: [TRANSFER_TOPIC] }]));
    const logs = rpcResult(r.text);
    if (!Array.isArray(logs)) throw new Error('eth_getLogs result is not an array');
    record('F6-eth_getLogs', logs.length > 0 ? 'pass' : 'inconclusive', {
      ms: r.ms, status: r.status, transferLogsInWindow: logs.length,
      windowBlocks: LOG_WINDOW_BLOCKS, fromBlock, toBlock: latest,
      ...(logs.length === 0
        ? { reason: `zero Transfer logs in latest ${LOG_WINDOW_BLOCKS} blocks: weak evidence, not a pass` }
        : {}),
    });
  } catch (e) { record('F6-eth_getLogs', 'fail', { error: e.message }); }

  // F7 — eth_gasPrice (fee check before any wallet action)
  try {
    const r = await rpc('F7-eth_gasPrice', 'eth_gasPrice', []);
    const wei = BigInt(rpcResult(r.text));
    record('F7-eth_gasPrice', wei > 0n ? 'pass' : 'fail',
      { ms: r.ms, status: r.status, gasPriceWei: wei.toString(),
        gasPriceGwei: Number(wei) / 1e9 });
  } catch (e) { record('F7-eth_gasPrice', 'fail', { error: e.message }); }

  const counts = transport.counts();
  const summary = {
    pass: checks.filter((c) => c.status === 'pass').length,
    fail: checks.filter((c) => c.status === 'fail').length,
    inconclusive: checks.filter((c) => c.status === 'inconclusive').length,
    total: checks.length,
  };
  const verdict =
    !transport.proven || counts.productClearnet > 0 || summary.fail > 0
      ? 'BLOCK'
      : summary.inconclusive > 0
        ? 'INCONCLUSIVE'
        : 'ALLOW';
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
    checksSummary: summary,
    counts,
    transportLog: transport.log,
  };
}
