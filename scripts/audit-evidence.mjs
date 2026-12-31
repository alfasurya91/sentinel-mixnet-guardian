#!/usr/bin/env node
// Audit evidence run (added 31 Dec 2026 after independent-audit review).
// Separate from evidence/last-run.json (24 Dec ALLOW) — never overwrites it.
// Collects, in one live session:
//  1. Egress observation: polls `ss -tnp` for this process while product
//     flows run; records every distinct remote endpoint and checks none
//     matches the resolved IPs of the product-flow destinations.
//     Honest limit: this VM egresses via a proxy, so remotes may be the
//     proxy/gateway, not final destinations; tcpdump is not installed.
//     This is socket-level observation, NOT packet capture.
//  2. Latency: F2-F7 via mixnet (n=3) vs direct clearnet baseline (n=3,
//     labelled measurement only, never a product path), median + p95.
//  3. Extra BNB-stack flows via mixnet: BSC testnet (97) and opBNB
//     testnet (5611) eth_chainId/eth_blockNumber/eth_gasPrice.
//  4. Bypass negative controls: unproven transport BLOCKs, revoked
//     proof BLOCKs, and a direct (unguarded) RPC fetch succeeds —
//     showing exactly what the guard prevents.
//  5. Testnet wallet balance (BSC testnet) for the end-to-end tx demo;
//     address from SENTINEL_TESTNET_ADDRESS env, no key involved here.
// Output: evidence/audit-2026-12-31.{json,md} generated from this run.
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lookup } from 'node:dns/promises';
import { ECHO_URLS, BSC_RPC_URL, BSC_LOGS_RPC_URL, SOURCIFY_URL, PRICE_URL, WATCH_TARGET } from '../src/config.mjs';
import { GuardedTransport } from '../src/transport.mjs';
import { root, setupWithRotation, fileBaselineCache } from '../src/setup.mjs';

const N = Number(process.env.AUDIT_N || 3);
const rpcBody = (method, params = []) => ({
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
});
const FLOWS = [
  { id: 'F2-eth_call', url: BSC_RPC_URL, init: rpcBody('eth_call', [{ to: WATCH_TARGET, data: '0x06fdde03' }, 'latest']) },
  { id: 'F3-sourcify', url: SOURCIFY_URL, init: {} },
  { id: 'F4-price', url: PRICE_URL, init: {} },
  { id: 'F5-eth_getBalance', url: BSC_RPC_URL, init: rpcBody('eth_getBalance', [WATCH_TARGET, 'latest']) },
  { id: 'F6-eth_getLogs', url: BSC_LOGS_RPC_URL, init: rpcBody('eth_blockNumber') },
  { id: 'F7-eth_gasPrice', url: BSC_RPC_URL, init: rpcBody('eth_gasPrice') },
];
const EXTRA_CHAINS = [
  { name: 'BSC testnet', chainId: 97, rpc: process.env.BSC_TESTNET_RPC_URL || 'https://bsc-testnet-rpc.publicnode.com' },
  // bnbchain.org opBNB testnet RPC timed out both direct and via mixnet
  // on 31 Dec 2026; publicnode answered eth_chainId 0x15eb (=5611).
  { name: 'opBNB testnet', chainId: 5611, rpc: process.env.OPBNB_TESTNET_RPC_URL || 'https://opbnb-testnet-rpc.publicnode.com' },
];

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)]; };

// --- egress polling -------------------------------------------------------
const remotes = new Map(); // "ip:port" -> firstSeen ISO
let polling = true;
async function pollEgress() {
  while (polling) {
    await new Promise((resolve) => {
      execFile('ss', ['-tnp', 'state', 'established'], (err, stdout) => {
        if (!err) {
          for (const line of stdout.split('\n')) {
            if (!line.includes(`pid=${process.pid},`)) continue;
            const cols = line.trim().split(/\s+/);
            const peer = cols[3]; // Recv-Q Send-Q Local Peer Process
            if (peer && !remotes.has(peer)) remotes.set(peer, new Date().toISOString());
          }
        }
        resolve();
      });
    });
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function main() {
  const startedAt = new Date().toISOString();
  const { setupMixTunnel, mixFetch } = await import('@nymproject/mix-fetch');
  const transport = new GuardedTransport({ mixFetch, echoUrls: ECHO_URLS, baselineCache: fileBaselineCache() });

  // Bypass controls that need no tunnel.
  const controls = [];
  const unproven = new GuardedTransport({ mixFetch, echoUrls: ECHO_URLS });
  try { await unproven.guardedFetch('control-unproven', BSC_RPC_URL, rpcBody('eth_chainId')); controls.push({ name: 'unproven transport', result: 'NOT BLOCKED (bad)' }); }
  catch (e) { controls.push({ name: 'unproven transport', result: `BLOCKED: ${e.message}` }); }

  const baseline = await transport.baselineEcho();
  const { gateway, setupMs } = await setupWithRotation(setupMixTunnel);
  const proof = await transport.proveTunnel();
  console.log(`gateway ${gateway.host} setup ${setupMs}ms proof=${proof.proven} exit=${proof.ip}`);
  if (!proof.proven) throw new Error('tunnel not proven — audit aborted, fail-closed');

  const poller = pollEgress();

  // Latency: mixnet first (product path), direct baseline after.
  const latency = [];
  for (const f of FLOWS) {
    const mix = [];
    for (let i = 0; i < N; i++) {
      try { const r = await transport.guardedFetch(f.id, f.url, f.init, 90_000); mix.push(r.ms); }
      catch (e) { mix.push(null); console.error(`${f.id} mixnet attempt failed: ${e.message}`); }
    }
    latency.push({ flow: f.id, url: f.url, mixnetMs: mix });
    console.log(`${f.id} mixnet ${JSON.stringify(mix)}`);
  }

  // Extra chains via mixnet.
  const extraChains = [];
  for (const c of EXTRA_CHAINS) {
    const out = { name: c.name, expectedChainId: c.chainId, rpc: c.rpc };
    for (const method of ['eth_chainId', 'eth_blockNumber', 'eth_gasPrice']) {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const r = await transport.guardedFetch(`${c.name}-${method}`, c.rpc, rpcBody(method), 90_000);
          out[method] = JSON.parse(r.text).result ?? JSON.parse(r.text).error;
          out[`${method}Ms`] = r.ms;
          out[`${method}Attempts`] = attempt;
          break;
        } catch (e) { out[method] = `error: ${e.message}`; out[`${method}Attempts`] = attempt; }
      }
    }
    out.chainIdOk = typeof out.eth_chainId === 'string' && out.eth_chainId.startsWith('0x')
      && Number(BigInt(out.eth_chainId)) === c.chainId;
    extraChains.push(out);
    console.log(`${c.name}: chainId=${out.eth_chainId} ok=${out.chainIdOk} block=${out.eth_blockNumber}`);
  }

  // Testnet wallet balance via mixnet (read-only; address only).
  let testnetWallet = null;
  const addr = process.env.SENTINEL_TESTNET_ADDRESS;
  if (addr) {
    try {
      const r = await transport.guardedFetch('testnet-balance', EXTRA_CHAINS[0].rpc, rpcBody('eth_getBalance', [addr, 'latest']), 90_000);
      const wei = BigInt(JSON.parse(r.text).result);
      testnetWallet = { address: addr, chain: 'BSC testnet (97)', balanceWei: wei.toString(), balanceTbnb: Number(wei) / 1e18 };
    } catch (e) { testnetWallet = { address: addr, error: e.message }; }
    console.log(`testnet wallet ${addr} balance=${testnetWallet.balanceTbnb ?? testnetWallet.error} tBNB`);
  }

  polling = false;
  await poller;

  // Revoked-proof control (after live flows, proof no longer needed).
  transport.revokeProof('audit control');
  try { await transport.guardedFetch('control-revoked', BSC_RPC_URL, rpcBody('eth_chainId')); controls.push({ name: 'revoked proof', result: 'NOT BLOCKED (bad)' }); }
  catch (e) { controls.push({ name: 'revoked proof', result: `BLOCKED: ${e.message}` }); }

  // Negative control: direct unguarded fetch succeeds (what guard prevents).
  const t0 = performance.now();
  const direct = await fetch(BSC_RPC_URL, { ...rpcBody('eth_chainId'), signal: AbortSignal.timeout(30_000) });
  controls.push({ name: 'direct unguarded RPC fetch (negative control)', result: `succeeded HTTP ${direct.status} in ${Math.round(performance.now() - t0)}ms — this is the leak path the guard removes` });

  // Direct latency baselines (labelled measurement, not a product path).
  for (const row of latency) {
    const f = FLOWS.find((x) => x.id === row.flow);
    const directMs = [];
    for (let i = 0; i < N; i++) {
      const t = performance.now();
      try { const r = await fetch(f.url, { ...f.init, signal: AbortSignal.timeout(30_000) }); await r.text(); directMs.push(Math.round(performance.now() - t)); }
      catch { directMs.push(null); }
    }
    row.directMs = directMs;
    const ok = (a) => a.filter((x) => x !== null);
    row.mixnetMedian = ok(row.mixnetMs).length ? median(ok(row.mixnetMs)) : null;
    row.mixnetP95 = ok(row.mixnetMs).length ? p95(ok(row.mixnetMs)) : null;
    row.directMedian = ok(directMs).length ? median(ok(directMs)) : null;
    row.directP95 = ok(directMs).length ? p95(ok(directMs)) : null;
  }

  // Destination IPs vs observed remotes.
  const destHosts = [...new Set([...FLOWS, ...EXTRA_CHAINS.map((c) => ({ url: c.rpc }))].map((f) => new URL(f.url).hostname))];
  const destIps = {};
  for (const h of destHosts) {
    try { destIps[h] = (await lookup(h, { all: true })).map((a) => a.address); }
    catch (e) { destIps[h] = [`lookup failed: ${e.code || e.message}`]; }
  }
  const remoteList = [...remotes.entries()].map(([peer, firstSeen]) => ({ peer, firstSeen }));
  const destIpSet = new Set(Object.values(destIps).flat());
  const directDestHits = remoteList.filter(({ peer }) => {
    const ip = peer.replace(/^\[(.*)\]:\d+$/, '$1').replace(/:\d+$/, '');
    return destIpSet.has(ip);
  });

  const evidence = {
    generatedAt: new Date().toISOString(), startedAt,
    note: 'Audit evidence run 31 Dec 2026. Separate from 24 Dec ALLOW evidence (evidence/last-run.json), which is preserved unchanged.',
    gateway: gateway.host, setupMs,
    baseline: { ip: baseline.ip, cached: Boolean(baseline.cached) },
    proof: { exitIp: proof.ip, proven: proof.proven, ms: proof.ms },
    counts: transport.counts(),
    egressObservation: {
      method: 'ss -tnp state established, polled every 250ms for this process during mixnet flows',
      honestLimit: 'Socket-level observation, not packet capture (tcpdump not installed on this VM). VM egress goes via a proxy, so remote endpoints are proxy/gateway endpoints, not final destinations. Short-lived connections between polls could be missed.',
      distinctRemotes: remoteList,
      destinationIps: destIps,
      directDestinationHits: directDestHits,
    },
    latency, extraChains, testnetWallet, controls,
    transportLog: transport.log,
  };
  writeFileSync(join(root, 'evidence', 'audit-2026-12-31.json'), JSON.stringify(evidence, null, 2));

  const md = `# Audit evidence run — 31 Dec 2026

Generated by \`scripts/audit-evidence.mjs\` from a real live run at
${evidence.generatedAt}. This supplements, and does not overwrite, the
24 Dec ALLOW evidence (\`evidence/last-run.json\`).

- Gateway: ${gateway.host} (setup ${setupMs} ms)
- Baseline IP: ${baseline.ip} (${baseline.cached ? 'local cache, zero clearnet' : 'labelled clearnet echo'})
- Mixnet exit IP: ${proof.ip} (proven=${proof.proven})
- Transport counts: ${JSON.stringify(evidence.counts)}

## Egress observation (socket-level, not packet capture)

Method: \`ss -tnp state established\` polled every 250 ms for this
process while the mixnet flows ran. tcpdump is not installed on this
VM and egress goes via a proxy, so remotes below are proxy/gateway
endpoints. Short-lived connections between polls could be missed —
this is supporting observation, not a packet-level proof.

Distinct remote endpoints observed (${remoteList.length}):
${remoteList.map((r) => `- ${r.peer} (first seen ${r.firstSeen})`).join('\n') || '- none captured'}

Product-flow destination IPs (DNS lookup):
${Object.entries(destIps).map(([h, ips]) => `- ${h}: ${ips.join(', ')}`).join('\n')}

Direct connections to a product destination IP: **${directDestHits.length}**

## Latency F2–F7: mixnet vs direct (n=${N} each, ms)

Direct column is a labelled measurement baseline only — product flows
have no clearnet code path.

| Flow | Mixnet median | Mixnet p95 | Direct median | Direct p95 | Mixnet samples | Direct samples |
|------|--------------|-----------|--------------|-----------|---------------|----------------|
${latency.map((r) => `| ${r.flow} | ${r.mixnetMedian ?? '—'} | ${r.mixnetP95 ?? '—'} | ${r.directMedian ?? '—'} | ${r.directP95 ?? '—'} | ${r.mixnetMs.join('/')} | ${r.directMs.join('/')} |`).join('\n')}

## Extra BNB-stack flows via mixnet

${extraChains.map((c) => `- ${c.name}: eth_chainId=${c.eth_chainId} (expected ${c.expectedChainId}, ok=${c.chainIdOk}), block=${c.eth_blockNumber}, gasPrice=${c.eth_gasPrice}`).join('\n')}

## Bypass controls

${controls.map((c) => `- ${c.name}: ${c.result}`).join('\n')}

## Testnet wallet (end-to-end tx demo)

${testnetWallet ? `- ${testnetWallet.address} on BSC testnet: balance ${testnetWallet.balanceTbnb ?? testnetWallet.error} tBNB` : '- not checked (SENTINEL_TESTNET_ADDRESS unset)'}
`;
  writeFileSync(join(root, 'evidence', 'audit-2026-12-31.md'), md);
  console.log('wrote evidence/audit-2026-12-31.{json,md}');
  console.log(`egress remotes=${remoteList.length} directDestHits=${directDestHits.length}`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(`AUDIT FAILED: ${e.message}`); process.exit(1); });
