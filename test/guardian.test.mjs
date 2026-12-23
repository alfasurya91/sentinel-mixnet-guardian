// Offline tests — mock transports, no network. The invariants under test
// are the product: fail-closed, zero product clearnet, honest report.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GuardedTransport, BlockedError } from '../src/transport.mjs';
import { runGuardian, decodeAbiString } from '../src/agent.mjs';
import { buildReport, reportMarkdown } from '../src/report.mjs';

const res = (body, status = 200) => ({ ok: status < 300, status, text: async () => body });
const abiString = (s) => {
  const b = Buffer.from(s);
  const pad = Buffer.alloc(Math.ceil(b.length / 32) * 32);
  b.copy(pad);
  return '0x' + (32).toString(16).padStart(64, '0') +
    b.length.toString(16).padStart(64, '0') + pad.toString('hex');
};

function mockTransport({ exitIp = '203.0.113.9', baselineIp = '198.51.100.4',
                         failFlow = null, reproofExitIp = null,
                         baselineCache = null, now = undefined } = {}) {
  const clearCalls = [];
  let echoCount = 0;
  const mixFetch = async (url, init) => {
    if (failFlow && url.includes(failFlow)) throw new Error('mixnet boom');
    if (url.includes('ipify')) {
      echoCount++;
      const ip = echoCount > 1 && reproofExitIp ? reproofExitIp : exitIp;
      return res(JSON.stringify({ ip }));
    }
    if (url.includes('bsc-dataseed') || url.includes('48.club')) {
      const { method } = JSON.parse(init.body);
      const result = {
        eth_call: abiString('Agent Ape Club'),
        eth_getBalance: '0xde0b6b3a7640000', // 1 BNB
        eth_getLogs: [{ transactionHash: '0xabc' }],
        eth_gasPrice: '0x2540be400', // 10 gwei
      }[method];
      if (result === undefined) throw new Error(`unexpected method ${method}`);
      return res(JSON.stringify({ result }));
    }
    if (url.includes('sourcify')) return res(JSON.stringify({ match: 'exact_match' }));
    if (url.includes('dexscreener')) return res(JSON.stringify({ pairs: [{ priceUsd: '446.09' }] }));
    throw new Error(`unexpected ${url}`);
  };
  const clearFetch = async (url) => { clearCalls.push(url); return res(JSON.stringify({ ip: baselineIp })); };
  const t = new GuardedTransport({
    mixFetch, clearFetch, baselineCache, now,
    echoUrls: ['https://api.ipify.org?format=json', 'https://api64.ipify.org?format=json'],
  });
  return { t, clearCalls, echoes: () => echoCount };
}

test('pre-proof product flow BLOCKs, zero clearnet', async () => {
  const { t, clearCalls } = mockTransport();
  await assert.rejects(t.guardedFetch('F2-eth_call', 'https://bsc-dataseed.bnbchain.org'), BlockedError);
  assert.equal(t.counts().productClearnet, 0);
  assert.equal(t.counts().blocked, 1);
  assert.equal(clearCalls.length, 0);
});

test('proof requires exit IP != baseline IP', async () => {
  const { t } = mockTransport({ exitIp: '198.51.100.4' }); // same as baseline
  await t.baselineEcho();
  const proof = await t.proveTunnel();
  assert.equal(proof.proven, false);
  await assert.rejects(t.guardedFetch('F3-sourcify', 'https://sourcify.dev/x'), BlockedError);
});

test('happy path: ALLOW, 6/6 product coverage, productClearnet 0', async () => {
  const { t, clearCalls } = mockTransport();
  await t.baselineEcho();
  assert.equal((await t.proveTunnel()).proven, true);
  const run = await runGuardian(t);
  assert.equal(run.verdict, 'ALLOW');
  assert.equal(run.checks.find((c) => c.id === 'F2-eth_call').detail.contractName, 'Agent Ape Club');
  assert.equal(run.checks.length, 6);
  assert.equal(run.checks.find((c) => c.id === 'F5-eth_getBalance').detail.balanceBnb, 1);
  assert.equal(run.checks.find((c) => c.id === 'F6-eth_getLogs').detail.transferLogsLatestBlock, 1);
  assert.equal(run.checks.find((c) => c.id === 'F7-eth_gasPrice').detail.gasPriceGwei, 10);
  assert.equal(run.counts.productClearnet, 0);
  assert.equal(clearCalls.length, 1); // baseline echo only
  const report = buildReport(run);
  assert.equal(report.coverage.productFlowsViaMixnet, 6);
  assert.equal(report.coverage.productFlowsTotal, 6);
  assert.equal(report.bypass.detected, false);
  assert.match(reportMarkdown(report), /Product clearnet requests: 0/);
});

test('mixnet failure mid-run BLOCKs verdict, no clearnet retry', async () => {
  const { t, clearCalls } = mockTransport({ failFlow: 'sourcify' });
  await t.baselineEcho();
  await t.proveTunnel();
  const run = await runGuardian(t);
  assert.equal(run.verdict, 'BLOCK');
  assert.equal(run.counts.productClearnet, 0);
  assert.equal(clearCalls.length, 1);
});

test('revoked proof BLOCKs next flow', async () => {
  const { t } = mockTransport();
  await t.baselineEcho();
  await t.proveTunnel();
  t.revokeProof('health echo failed');
  await assert.rejects(t.guardedFetch('F4-price', 'https://api.dexscreener.com/x'), BlockedError);
});

test('decodeAbiString round-trip + empty', () => {
  assert.equal(decodeAbiString(abiString('Agent Ape Club')), 'Agent Ape Club');
  assert.equal(decodeAbiString('0x'), null);
});

test('report renders NOT RUN instead of inventing numbers', () => {
  const report = buildReport({ verdict: 'BLOCK', tunnel: {}, counts: { productClearnet: 0 }, transportLog: [] });
  assert.match(reportMarkdown(report), /NOT RUN/);
  assert.equal(report.coverage.flowsViaMixnet, 0);
});

test('continuous re-proof: re-echo before flow 4, proof count 2', async () => {
  const { t, echoes } = mockTransport();
  await t.baselineEcho();
  await t.proveTunnel();
  const run = await runGuardian(t);
  assert.equal(run.verdict, 'ALLOW');
  assert.equal(echoes(), 2); // initial proof + 1 re-proof (6 flows, every 3)
  assert.equal(run.counts.proofs, 2);
  assert.ok(t.log.some((l) => l.flow === 'F1-echo-reproof' && l.proven));
});

test('re-proof returning baseline IP revokes proof and BLOCKs', async () => {
  const { t, clearCalls } = mockTransport({ reproofExitIp: '198.51.100.4' }); // == baseline
  await t.baselineEcho();
  await t.proveTunnel();
  const run = await runGuardian(t);
  assert.equal(run.verdict, 'BLOCK');
  assert.equal(t.proven, false);
  assert.ok(t.log.some((l) => l.flow === 'proof-revoked'));
  assert.equal(run.counts.productClearnet, 0);
  assert.equal(clearCalls.length, 1); // baseline only, no clearnet retry
});

test('baseline cache: fresh cache = zero clearnet; stale rotates provider', async () => {
  let stored = { ip: '198.51.100.4', providerIndex: 0, fetchedAt: 1_000_000 };
  const cache = { read: () => stored, write: (e) => { stored = e; } };
  // fresh (1h old, TTL 24h)
  const a = mockTransport({ baselineCache: cache, now: () => 1_000_000 + 3600_000 });
  const r1 = await a.t.baselineEcho();
  assert.equal(r1.cached, true);
  assert.equal(a.clearCalls.length, 0);
  assert.equal(a.t.counts().baselineCache, 1);
  // stale (25h old): refresh via next provider in rotation (index 1)
  const b = mockTransport({ baselineCache: cache, now: () => 1_000_000 + 25 * 3600_000 });
  const r2 = await b.t.baselineEcho();
  assert.equal(r2.cached, false);
  assert.deepEqual(b.clearCalls, ['https://api64.ipify.org?format=json']);
  assert.equal(stored.providerIndex, 1);
});
