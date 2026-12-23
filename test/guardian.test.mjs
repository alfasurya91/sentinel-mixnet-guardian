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
                         baselineCache = null, now = undefined,
                         balanceWei = '0xde0b6b3a7640000', // 1 BNB
                         logs = [{ transactionHash: '0xabc' }],
                         sourcifyName = 'AgentApeClub', sourcifyMatch = 'exact_match' } = {}) {
  const clearCalls = [];
  const rpcCalls = [];
  let echoCount = 0;
  const mixFetch = async (url, init) => {
    if (failFlow && url.includes(failFlow)) throw new Error('mixnet boom');
    if (url.includes('ipify')) {
      echoCount++;
      const ip = echoCount > 1 && reproofExitIp ? reproofExitIp : exitIp;
      return res(JSON.stringify({ ip }));
    }
    if (url.includes('bsc-dataseed') || url.includes('48.club')) {
      const { method, params } = JSON.parse(init.body);
      rpcCalls.push({ method, params });
      const result = {
        eth_call: abiString('Agent Ape Club'),
        eth_getBalance: balanceWei,
        eth_blockNumber: '0x1000', // 4096
        eth_getLogs: logs,
        eth_gasPrice: '0x2540be400', // 10 gwei
      }[method];
      if (result === undefined) throw new Error(`unexpected method ${method}`);
      return res(JSON.stringify({ result }));
    }
    if (url.includes('sourcify')) return res(JSON.stringify({
      match: sourcifyMatch, chainId: '56',
      address: '0x31da612e74db1751f0B474b4607493B4fa4d9bd5',
      compilation: { name: sourcifyName },
    }));
    if (url.includes('dexscreener')) return res(JSON.stringify({ pairs: [{ priceUsd: '446.09' }] }));
    throw new Error(`unexpected ${url}`);
  };
  const clearFetch = async (url) => { clearCalls.push(url); return res(JSON.stringify({ ip: baselineIp })); };
  const t = new GuardedTransport({
    mixFetch, clearFetch, baselineCache, now,
    echoUrls: ['https://api.ipify.org?format=json', 'https://api64.ipify.org?format=json'],
  });
  return { t, clearCalls, rpcCalls, echoes: () => echoCount };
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
  assert.equal(run.checks.find((c) => c.id === 'F6-eth_getLogs').detail.transferLogsInWindow, 1);
  assert.equal(run.checks.find((c) => c.id === 'F3-sourcify').detail.nameCrossCheck, 'pass');
  assert.deepEqual(run.checksSummary, { pass: 6, fail: 0, inconclusive: 0, total: 6 });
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

test('continuous re-proof: re-echo every 3 product requests, proof count 3', async () => {
  const { t, echoes } = mockTransport();
  await t.baselineEcho();
  await t.proveTunnel();
  const run = await runGuardian(t);
  assert.equal(run.verdict, 'ALLOW');
  // 7 guarded requests (F6 = blockNumber + getLogs), re-proof every 3:
  // initial proof + re-proof before F5 + re-proof before F7.
  assert.equal(echoes(), 3);
  assert.equal(run.counts.proofs, 3);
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

test('empty evidence is INCONCLUSIVE, never a pass: zero balance + zero logs', async () => {
  const { t } = mockTransport({ balanceWei: '0x0', logs: [] });
  await t.baselineEcho();
  await t.proveTunnel();
  const run = await runGuardian(t);
  assert.equal(run.checks.find((c) => c.id === 'F5-eth_getBalance').status, 'inconclusive');
  assert.equal(run.checks.find((c) => c.id === 'F6-eth_getLogs').status, 'inconclusive');
  assert.equal(run.checks.find((c) => c.id === 'F5-eth_getBalance').ok, false);
  assert.deepEqual(run.checksSummary, { pass: 4, fail: 0, inconclusive: 2, total: 6 });
  assert.equal(run.verdict, 'INCONCLUSIVE'); // not ALLOW, not BLOCK
  assert.equal(run.counts.productClearnet, 0);
  const report = buildReport(run);
  assert.match(reportMarkdown(report), /2 inconclusive/);
  assert.match(reportMarkdown(report), /F5-eth_getBalance: \*\*inconclusive\*\*/);
});

test('Sourcify name cross-check: mismatch is inconclusive, non-exact is fail', async () => {
  const a = mockTransport({ sourcifyName: 'SomeOtherContract' });
  await a.t.baselineEcho();
  await a.t.proveTunnel();
  const runA = await runGuardian(a.t);
  const f3a = runA.checks.find((c) => c.id === 'F3-sourcify');
  assert.equal(f3a.status, 'inconclusive');
  assert.equal(f3a.detail.nameCrossCheck, 'mismatch');
  assert.equal(f3a.detail.onchainName, 'Agent Ape Club');
  assert.equal(runA.verdict, 'INCONCLUSIVE');

  const b = mockTransport({ sourcifyMatch: 'match' });
  await b.t.baselineEcho();
  await b.t.proveTunnel();
  const runB = await runGuardian(b.t);
  assert.equal(runB.checks.find((c) => c.id === 'F3-sourcify').status, 'fail');
  assert.equal(runB.verdict, 'BLOCK');
});

test('F6 queries the latest 200-block window anchored at eth_blockNumber', async () => {
  const { t, rpcCalls } = mockTransport();
  await t.baselineEcho();
  await t.proveTunnel();
  const run = await runGuardian(t);
  const logsCall = rpcCalls.find((c) => c.method === 'eth_getLogs');
  // mock latest block = 4096, window 200 -> from 3897 (0xf39) to 4096 (0x1000)
  assert.equal(logsCall.params[0].fromBlock, '0xf39');
  assert.equal(logsCall.params[0].toBlock, '0x1000');
  const f6 = run.checks.find((c) => c.id === 'F6-eth_getLogs');
  assert.equal(f6.detail.windowBlocks, 200);
  assert.equal(f6.detail.fromBlock, 3897);
  assert.equal(f6.detail.toBlock, 4096);
});
