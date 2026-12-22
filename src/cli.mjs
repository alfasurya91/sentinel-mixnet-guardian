#!/usr/bin/env node
// CLI: demo | guard | report
//   demo   — full lifecycle: baseline echo → tunnel setup (allowlist
//            rotation, setup-timeout race) → proof → guardian checks →
//            verdict + routing report written to evidence/
//   guard  — same as demo, exit code 0 only on ALLOW (for wallet hooks)
//   report — regenerate report markdown from evidence/last-run.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ECHO_URL, GATEWAY_ALLOWLIST } from './config.mjs';
import { GuardedTransport } from './transport.mjs';
import { runGuardian } from './agent.mjs';
import { buildReport, reportMarkdown } from './report.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SETUP_TIMEOUT_MS = Number(process.env.SETUP_TIMEOUT_MS || 120_000);

async function setupWithRotation(setupMixTunnel) {
  const start = Math.floor(Math.random() * GATEWAY_ALLOWLIST.length);
  const order = GATEWAY_ALLOWLIST.map((_, i) => GATEWAY_ALLOWLIST[(start + i) % GATEWAY_ALLOWLIST.length]);
  let lastError;
  for (const gw of order) {
    const t = performance.now();
    try {
      await Promise.race([
        setupMixTunnel({ preferredGateway: gw.id }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`setup timeout ${SETUP_TIMEOUT_MS}ms`)), SETUP_TIMEOUT_MS)),
      ]);
      return { gateway: gw, setupMs: Math.round(performance.now() - t) };
    } catch (e) {
      lastError = e;
      console.error(`gateway ${gw.host} failed (${e.message}); rotating…`);
    }
  }
  throw new Error(`all ${order.length} allowlisted gateways failed: ${lastError?.message}`);
}

async function demo() {
  const { setupMixTunnel, mixFetch } = await import('@nymproject/mix-fetch');
  const transport = new GuardedTransport({ mixFetch, echoUrl: ECHO_URL });

  const baseline = await transport.baselineEcho();
  console.log(`baseline clearnet IP: ${baseline.ip} (${baseline.ms} ms) [labelled baseline only]`);

  const { gateway, setupMs } = await setupWithRotation(setupMixTunnel);
  console.log(`mixnet tunnel up via ${gateway.host} in ${setupMs} ms`);

  const proof = await transport.proveTunnel();
  console.log(`tunnel proof: exit IP ${proof.ip ?? '—'} proven=${proof.proven} (${proof.ms} ms)`);
  if (!proof.proven) {
    console.log('VERDICT: BLOCK — tunnel not proven, guardian refuses to run (fail-closed).');
    return { verdict: 'BLOCK', transport };
  }

  const run = await runGuardian(transport);
  for (const c of run.checks) console.log(`${c.ok ? '✅' : '⛔'} ${c.id}: ${JSON.stringify(c.detail)}`);
  console.log(`counts: ${JSON.stringify(run.counts)}`);
  console.log(`VERDICT: ${run.verdict}`);

  const report = buildReport(run);
  mkdirSync(join(root, 'evidence'), { recursive: true });
  writeFileSync(join(root, 'evidence', 'last-run.json'), JSON.stringify(run, null, 2));
  writeFileSync(join(root, 'evidence', 'routing-report.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(root, 'evidence', 'routing-report.md'), reportMarkdown(report));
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
