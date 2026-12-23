#!/usr/bin/env node
// Example gated action: a real BSC *testnet* read (chain 97).
// This is the kind of command a wallet/agent CLI would run after the
// guardian ALLOWs: it only executes when wrapped by wallet-hook.sh
// and the verdict is ALLOW. On BLOCK or INCONCLUSIVE the hook never
// runs it. Read-only, no keys, no funds.
//
// Honest scope: the hook gates the *decision*. This read itself goes
// over plain HTTPS — routing the wrapped command's own traffic
// privately is that command's transport job, not the guardian's.
const RPC = process.env.BSC_TESTNET_RPC_URL || 'https://bsc-testnet-rpc.publicnode.com';
const rpc = async (method, params = []) => {
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json();
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result;
};
const chainId = Number(BigInt(await rpc('eth_chainId')));
const block = Number(BigInt(await rpc('eth_blockNumber')));
const gasGwei = Number(BigInt(await rpc('eth_gasPrice'))) / 1e9;
console.log(`BSC testnet read executed: chainId=${chainId} block=${block} gasPrice=${gasGwei} gwei`);
if (chainId !== 97) { console.error('unexpected chainId, expected 97'); process.exit(1); }
