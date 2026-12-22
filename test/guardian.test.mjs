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

function mockTransport({ exitIp = '203.0.113.9', baselineIp = '198.51.100.4', failFlow = null } = {}) {
  const clearCalls = [];
  const mixFetch = async (url) => {
    if (failFlow && url.includes(failFlow)) throw new Error('mixnet boom');
    if (url.includes('ipify')) return res(JSON.stringify({ ip: exitIp }));
    if (url.includes('bsc-dataseed')) return res(JSON.stringify({ result: abiString('Agent Ape Club') }));
    if (url.includes('sourcify')) return res(JSON.stringify({ match: 'exact_match' }));
    if (url.includes('dexscreener')) return res(JSON.stringify({ pairs: [{ priceUsd: '446.09' }] }));
    throw new Error(`unexpected ${url}`);
  };
  const clearFetch = async (url) => { clearCalls.push(url); return res(JSON.stringify({ ip: baselineIp })); };
  const t = new GuardedTransport({ mixFetch, clearFetch, echoUrl: 'https://api.ipify.org?format=json' });
  return { t, clearCalls };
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

test('happy path: ALLOW, 4/4 coverage, productClearnet 0', async () => {
  const { t, clearCalls } = mockTransport();
  await t.baselineEcho();
  assert.equal((await t.proveTunnel()).proven, true);
  const run = await runGuardian(t);
  assert.equal(run.verdict, 'ALLOW');
  assert.equal(run.checks.find((c) => c.id === 'F2-eth_call').detail.contractName, 'Agent Ape Club');
  assert.equal(run.counts.productClearnet, 0);
  assert.equal(clearCalls.length, 1); // baseline echo only
  const report = buildReport(run);
  assert.equal(report.coverage.flowsViaMixnet, 4);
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
