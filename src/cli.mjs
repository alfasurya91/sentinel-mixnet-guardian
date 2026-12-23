#!/usr/bin/env node
// CLI: demo | guard | report
//   demo   — full lifecycle: baseline (cached) → tunnel setup (allowlist
//            selection, setup-timeout race) → proof → guardian checks →
//            verdict + routing report written to evidence/
//   guard  — same as demo, exit code 0 only on ALLOW (for wallet
//            hooks). INCONCLUSIVE (empty evidence) and BLOCK both
//            exit 1: inconclusive never releases a wallet action.
//   report — regenerate report markdown from evidence/last-run.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ECHO_URLS } from './config.mjs';
import { GuardedTransport } from './transport.mjs';
import { runGuardian } from './agent.mjs';
import { buildReport, reportMarkdown } from './report.mjs';
import { root, setupWithRotation, fileBaselineCache } from './setup.mjs';

const ICON = { pass: '✅', fail: '⛔', inconclusive: '⚠️' };

async function demo() {
  const { setupMixTunnel, mixFetch } = await import('@nymproject/mix-fetch');
  const transport = new GuardedTransport({
    mixFetch, echoUrls: ECHO_URLS, baselineCache: fileBaselineCache(),
  });
  const lines = [];
  const log = (s) => { lines.push(s); console.log(s); };

  const baseline = await transport.baselineEcho();
  log(baseline.cached
    ? `baseline IP: ${baseline.ip} [local cache, zero clearnet requests this run]`
    : `baseline clearnet IP: ${baseline.ip} (${baseline.ms} ms) [labelled baseline only, now cached 24h]`);

  const { gateway, setupMs } = await setupWithRotation(setupMixTunnel);
  log(`mixnet tunnel up via ${gateway.host} in ${setupMs} ms`);

  const proof = await transport.proveTunnel();
  log(`tunnel proof: exit IP ${proof.ip ?? '—'} proven=${proof.proven} (${proof.ms} ms)`);
  if (!proof.proven) {
    log('VERDICT: BLOCK — tunnel not proven, guardian refuses to run (fail-closed).');
    mkdirSync(join(root, 'evidence'), { recursive: true });
    writeFileSync(join(root, 'evidence', 'last-run-transcript.txt'), lines.join('\n') + '\n');
    return { verdict: 'BLOCK', transport };
  }

  const run = await runGuardian(transport);
  for (const c of run.checks)
    log(`${ICON[c.status]} ${c.id} [${c.status}]: ${JSON.stringify(c.detail)}`);
  log(`checks: ${run.checksSummary.pass} pass, ${run.checksSummary.inconclusive} inconclusive, ${run.checksSummary.fail} fail`);
  log(`counts: ${JSON.stringify(run.counts)}`);
  log(`VERDICT: ${run.verdict}`);

  const report = buildReport(run);
  mkdirSync(join(root, 'evidence'), { recursive: true });
  writeFileSync(join(root, 'evidence', 'last-run.json'), JSON.stringify(run, null, 2));
  writeFileSync(join(root, 'evidence', 'routing-report.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(root, 'evidence', 'routing-report.md'), reportMarkdown(report));
  writeFileSync(join(root, 'evidence', 'last-run-transcript.txt'),
    lines.join('\n') + '\n');
  console.log('routing report → evidence/routing-report.md');
  return { verdict: run.verdict, transport };
}

const cmd = process.argv[2] || 'demo';
if (cmd === 'demo' || cmd === 'guard') {
  demo()
    .then(({ verdict }) => process.exit(cmd === 'guard' && verdict !== 'ALLOW' ? 1 : 0))
    .catch((e) => { console.error(`BLOCK: ${e.message}`); process.exit(1); });
} else if (cmd === 'report') {
  const run = JSON.parse(readFileSync(join(root, 'evidence', 'last-run.json'), 'utf8'));
  const report = buildReport(run);
  writeFileSync(join(root, 'evidence', 'routing-report.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(root, 'evidence', 'routing-report.md'), reportMarkdown(report));
  console.log(reportMarkdown(report));
} else {
  console.error('usage: node src/cli.mjs demo|guard|report');
  process.exit(2);
}
