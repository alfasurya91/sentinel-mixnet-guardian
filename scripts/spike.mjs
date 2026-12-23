#!/usr/bin/env node
// Live spike: N guardian runs over one tunnel, to give F5-F7 (added
// 23 Dec 2026) the same n=5 latency evidence F2-F4 got in the 22 Dec
// spike. Warm-tunnel runs: setup + initial proof once, then the
// guardian (incl. continuous re-proof) runs N times. Every attempt
// is recorded honestly — a failed flow or inconclusive check stays
// in the data. Writes evidence/spike-f5f7.json + .md.
//
// Usage: node scripts/spike.mjs [runs=5]
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ECHO_URLS, PRODUCT_FLOWS } from '../src/config.mjs';
import { GuardedTransport } from '../src/transport.mjs';
import { runGuardian } from '../src/agent.mjs';
import { flowStats } from '../src/report.mjs';
import { root, setupWithRotation, fileBaselineCache } from '../src/setup.mjs';

const RUNS = Number(process.argv[2] || 5);
const { setupMixTunnel, mixFetch } = await import('@nymproject/mix-fetch');
const transport = new GuardedTransport({
  mixFetch, echoUrls: ECHO_URLS, baselineCache: fileBaselineCache(),
});

const baseline = await transport.baselineEcho();
console.log(`baseline IP: ${baseline.ip} [${baseline.cached ? 'cache, zero clearnet' : 'clearnet echo'}]`);
const { gateway, setupMs } = await setupWithRotation(setupMixTunnel);
console.log(`mixnet tunnel up via ${gateway.host} in ${setupMs} ms`);
const proof = await transport.proveTunnel();
console.log(`tunnel proof: exit IP ${proof.ip ?? '—'} proven=${proof.proven} (${proof.ms} ms)`);
if (!proof.proven) {
  console.error('BLOCK: tunnel not proven — spike aborted, no clearnet fallback.');
  process.exit(1);
}

const runs = [];
for (let i = 1; i <= RUNS; i++) {
  const logStart = transport.log.length;
  const run = await runGuardian(transport);
  const entry = {
    run: i,
    verdict: run.verdict,
    checksSummary: run.checksSummary,
    checks: run.checks.map((c) => ({ id: c.id, status: c.status, detail: c.detail })),
    transportLog: transport.log.slice(logStart),
  };
  runs.push(entry);
  console.log(`run ${i}/${RUNS}: ${run.verdict} ` +
    `(${run.checksSummary.pass} pass, ${run.checksSummary.inconclusive} inconclusive, ${run.checksSummary.fail} fail) ` +
    run.checks.map((c) => `${c.id.split('-')[0]}:${c.status}${c.detail.ms ? `/${c.detail.ms}ms` : ''}`).join(' '));
  if (!transport.proven) {
    console.error('proof revoked mid-spike — stopping (fail-closed).');
    break;
  }
}

const allLog = runs.flatMap((r) => r.transportLog);
const flows = PRODUCT_FLOWS.map((f) => flowStats(allLog, f.id));
const spike = {
  kind: 'sentinel-spike-f5f7',
  generatedAt: new Date().toISOString(),
  note: 'Warm-tunnel repeated guardian runs (setup + initial proof once). ' +
    'F2-F4 n=5 evidence is the 22 Dec 2026 cold spike (evidence/routing-report-v0.md); ' +
    'this spike gives F5-F7 n=' + runs.length + ' on the same terms. ' +
    'Check status pass/fail/inconclusive is recorded per run; empty evidence is inconclusive, not a pass.',
  gateway: gateway.host,
  setupMs,
  baselineSource: transport.baselineSource,
  mixnetExitIp: transport.mixnetExitIp,
  counts: transport.counts(),
  flows,
  runs,
};
mkdirSync(join(root, 'evidence'), { recursive: true });
writeFileSync(join(root, 'evidence', 'spike-f5f7.json'), JSON.stringify(spike, null, 2));

const row = (f) => {
  const lat = f.latencyMs
    ? `${f.latencyMs.min}/${f.latencyMs.p50}/${f.latencyMs.p95}/${f.latencyMs.max} (n=${f.latencyMs.n})`
    : 'NOT RUN';
  return `| ${f.flow} | ${f.mixnetSuccess}/${f.attempts} | ${lat} | ${f.blocked} |`;
};
const md = [
  '# Sentinel spike — F5–F7 latency evidence (warm tunnel)',
  '',
  `Generated: ${spike.generatedAt} · Gateway: ${gateway.host} (setup ${setupMs} ms) · ` +
    `Exit IP ${transport.mixnetExitIp} · productClearnet: ${spike.counts.productClearnet}`,
  '',
  spike.note,
  '',
  '| Flow | Mixnet success | Latency ms (min/p50/p95/max) | Blocked |',
  '|------|---------------|------------------------------|---------|',
  ...flows.map(row),
  '',
  'Per-run verdicts: ' + runs.map((r) =>
    `run ${r.run} ${r.verdict} (${r.checksSummary.pass}P/${r.checksSummary.inconclusive}I/${r.checksSummary.fail}F)`).join(' · '),
  '',
].join('\n');
writeFileSync(join(root, 'evidence', 'spike-f5f7.md'), md);
console.log(md);
