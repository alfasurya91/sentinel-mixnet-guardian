#!/usr/bin/env node
// Optional end-to-end demo (added 31 Dec 2026): ONE zero-value
// self-transfer on BSC *testnet* (chain 97), signed locally with a
// dedicated throwaway testnet wallet, broadcast and receipt-checked
// through the Nym mixnet via GuardedTransport.
//
// The guardian itself stays read-only and never signs (src/ has no
// signing code). This example is the wallet-side action a hook would
// release on ALLOW, showing the broadcast path can also go private.
//
// Safety: testnet only (hard chainId=97 check), value 0, key read from
// ~/.sentinel-testnet/wallet.json (0600, never committed, never
// printed; passed to `cast` via environment, not argv). If the wallet
// has no tBNB (faucet needed), exits with that blocker — it never
// buys anything and never touches mainnet or real funds.
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ECHO_URLS } from '../src/config.mjs';
import { GuardedTransport } from '../src/transport.mjs';
import { root, setupWithRotation, fileBaselineCache } from '../src/setup.mjs';

const RPC = process.env.BSC_TESTNET_RPC_URL || 'https://bsc-testnet-rpc.publicnode.com';
const CAST = process.env.CAST_BIN || join(homedir(), 'workspace/tools/foundry/cast');
const rpcBody = (method, params = []) => ({
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
});

async function main() {
  const keyFile = join(homedir(), '.sentinel-testnet', 'wallet.json');
  if (!existsSync(keyFile)) throw new Error(`no testnet wallet at ${keyFile} — create one with: cast wallet new --json > ${keyFile} (chmod 600)`);
  const wallet = JSON.parse(readFileSync(keyFile, 'utf8'));
  const entry = Array.isArray(wallet) ? wallet[0] : wallet;
  const address = entry.address;
  const privateKey = entry.private_key || entry.privateKey;
  if (!address || !privateKey) throw new Error('wallet file missing address/private_key');
  console.log(`testnet wallet: ${address} (key stays in ${keyFile})`);

  const { setupMixTunnel, mixFetch } = await import('@nymproject/mix-fetch');
  const transport = new GuardedTransport({ mixFetch, echoUrls: ECHO_URLS, baselineCache: fileBaselineCache() });
  await transport.baselineEcho();
  const { gateway } = await setupWithRotation(setupMixTunnel);
  const proof = await transport.proveTunnel();
  console.log(`tunnel via ${gateway.host}, exit ${proof.ip}, proven=${proof.proven}`);
  if (!proof.proven) throw new Error('tunnel not proven — BLOCK, no broadcast');

  const rpc = async (flow, method, params = []) => {
    const r = await transport.guardedFetch(flow, RPC, rpcBody(method, params), 90_000);
    const body = JSON.parse(r.text);
    if (body.error) throw new Error(`${method}: ${body.error.message}`);
    return body.result;
  };

  const chainId = Number(BigInt(await rpc('tx-chainId', 'eth_chainId')));
  if (chainId !== 97) throw new Error(`unexpected chainId ${chainId}, expected 97 (BSC testnet) — refusing`);
  const balance = BigInt(await rpc('tx-balance', 'eth_getBalance', [address, 'latest']));
  console.log(`chainId=97 balance=${Number(balance) / 1e18} tBNB`);
  if (balance === 0n) {
    console.log(`BLOCKER: wallet has 0 tBNB. Fund ${address} from a BSC testnet faucet, then re-run. Nothing was sent.`);
    process.exit(3);
  }
  const nonce = Number(BigInt(await rpc('tx-nonce', 'eth_getTransactionCount', [address, 'latest'])));
  const gasPrice = BigInt(await rpc('tx-gasPrice', 'eth_gasPrice'));

  // Sign locally, offline. Key via environment only.
  const raw = await new Promise((resolve, reject) => {
    execFile(CAST, ['mktx', '--nonce', String(nonce), '--gas-price', gasPrice.toString(),
      '--gas-limit', '21000', '--chain', '97', address, '--value', '0'],
    { env: { ...process.env, ETH_PRIVATE_KEY: privateKey } },
    (err, stdout, stderr) => err ? reject(new Error(`cast mktx failed: ${stderr || err.message}`)) : resolve(stdout.trim()));
  });
  console.log(`signed locally (nonce=${nonce}, gasPrice=${gasPrice} wei, value=0, to=self)`);

  const hash = await rpc('tx-broadcast', 'eth_sendRawTransaction', [raw]);
  console.log(`broadcast via mixnet: ${hash}`);
  let receipt = null;
  for (let i = 0; i < 30 && !receipt; i++) {
    await new Promise((r) => setTimeout(r, 4000));
    receipt = await rpc('tx-receipt', 'eth_getTransactionReceipt', [hash]);
  }
  const evidence = {
    generatedAt: new Date().toISOString(), chain: 'BSC testnet', chainId: 97,
    from: address, to: address, valueWei: '0', nonce, hash,
    receipt: receipt && { status: receipt.status, blockNumber: Number(BigInt(receipt.blockNumber)), gasUsed: Number(BigInt(receipt.gasUsed)) },
    broadcastTransport: 'Nym mixnet via GuardedTransport (exit IP proven before broadcast)',
    exitIp: proof.ip, gateway: gateway.host,
    explorer: `https://testnet.bscscan.com/tx/${hash}`,
    counts: transport.counts(),
  };
  writeFileSync(join(root, 'evidence', 'testnet-tx.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
  if (!receipt || receipt.status !== '0x1') process.exit(1);
}

main().then(() => process.exit(0)).catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
