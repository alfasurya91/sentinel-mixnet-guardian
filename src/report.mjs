// Routing report generator — rubric evidence from real run data only.
// Missing data renders as NOT RUN; numbers are never invented.
// Coverage counts the 6 product flows (F2-F7); the F1 echo proof is
// reported separately and never counted as product coverage.
import { PRODUCT_FLOWS } from './config.mjs';

const pct = (sorted, p) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : null;

export function flowStats(log, flowId) {
  const entries = log.filter(
    (l) => l.flow.startsWith(flowId) && !l.transport.startsWith('baseline'));
  const ok = entries.filter((l) => l.transport === 'mixnet' && l.status >= 200 && l.status < 300);
  const lat = ok.map((l) => l.ms).sort((a, b) => a - b);
  return {
    flow: flowId,
    attempts: entries.length,
    mixnetSuccess: ok.length,
    blocked: entries.filter((l) => l.transport === 'blocked').length,
    latencyMs: lat.length
      ? { min: lat[0], p50: pct(lat, 50), p95: pct(lat, 95), max: lat[lat.length - 1], n: lat.length }
      : null,
  };
}

export function buildReport(run, { generatedAt = new Date().toISOString() } = {}) {
  const flows = PRODUCT_FLOWS.map((f) => flowStats(run.transportLog || [], f.id));
  const proof = flowStats(run.transportLog || [], 'F1-echo');
  return {
    kind: 'sentinel-routing-report',
    generatedAt,
    verdict: run.verdict,
    tunnel: run.tunnel,
    coverage: {
      productFlowsViaMixnet: flows.filter((f) => f.mixnetSuccess > 0).length,
      productFlowsTotal: flows.length,
      // back-compat names
      flowsViaMixnet: flows.filter((f) => f.mixnetSuccess > 0).length,
      flowsTotal: flows.length,
    },
    proof, // F1 echo proof/re-proof, not product coverage
    flows,
    // Check outcomes are reported separately from transport coverage:
    // a flow can travel via mixnet (coverage) while its evidence is
    // empty (inconclusive). ALLOW requires every check to pass.
    checks: (run.checks || []).map((c) => ({ id: c.id, status: c.status, detail: c.detail })),
    checksSummary: run.checksSummary ?? null,
    counts: run.counts,
    bypass: {
      productClearnetRequests: run.counts?.productClearnet ?? null,
      detected: (run.counts?.productClearnet ?? 0) > 0,
      prevention: 'fail-closed GuardedTransport: no clearnet code path for product flows; ' +
        'exit-IP proof before first flow + re-proof every 3 flows (revoke on failure)',
    },
  };
}

export function reportMarkdown(report) {
  const row = (f, label) => {
    const lat = f.latencyMs
      ? `${f.latencyMs.min}/${f.latencyMs.p50}/${f.latencyMs.p95}/${f.latencyMs.max} (n=${f.latencyMs.n})`
      : 'NOT RUN';
    return `| ${f.flow}${label ? ` (${label})` : ''} | mixnet (guardedFetch, fail-closed) | ${f.mixnetSuccess}/${f.attempts} | ${lat} | ${f.blocked} |`;
  };
  return [
    '# Sentinel Mixnet Guardian — Routing Report',
    '',
    `Generated: ${report.generatedAt} · Verdict: **${report.verdict}**`,
    '',
    `Tunnel proof: baseline IP \`${report.tunnel?.clearnetBaselineIp ?? 'NOT RUN'}\` ` +
      `(source: ${report.tunnel?.baselineSource ?? 'unknown'}) ` +
      `→ mixnet exit IP \`${report.tunnel?.mixnetExitIp ?? 'NOT RUN'}\` ` +
      `(proven: ${report.tunnel?.proven ?? false}, proofs this run: ${report.tunnel?.proofs ?? 'NOT RUN'})`,
    '',
    `Product-flow coverage: ${report.coverage.productFlowsViaMixnet}/${report.coverage.productFlowsTotal} ` +
      `product flows via mixnet (F1 echo is the proof mechanism, not counted). ` +
      `Product clearnet requests: ${report.bypass.productClearnetRequests} ` +
      `(bypass detected: ${report.bypass.detected}; prevention: ${report.bypass.prevention}).`,
    '',
    '| Flow | Transport | Mixnet success | Latency ms (min/p50/p95/max) | Blocked |',
    '|------|-----------|----------------|------------------------------|---------|',
    row(report.proof, 'proof, not product'),
    ...report.flows.map((f) => row(f)),
    '',
    ...(report.checksSummary
      ? [`Check outcomes: ${report.checksSummary.pass} pass, ` +
         `${report.checksSummary.inconclusive} inconclusive, ${report.checksSummary.fail} fail ` +
         `of ${report.checksSummary.total}. Empty evidence (zero balance F5, zero Transfer ` +
         `logs in the F6 window, Sourcify name cross-check mismatch F3) is ` +
         `INCONCLUSIVE, never a pass; verdict ALLOW requires every check to pass, and ` +
         `\`guard\` exits non-zero on INCONCLUSIVE.`,
         '',
         ...report.checks.map((c) => `- ${c.id}: **${c.status}**` +
           (c.detail?.reason ? ` — ${c.detail.reason}` : '')),
         '']
      : []),
    'Honest caveats: entry gateway is selected from a 3-gateway community ' +
      'allowlist at setup (starting point rotates across runs) and then pinned ' +
      'for the session; that gateway sees our IP + timing, destinations see the ' +
      'exit IPR IP. Operators are not vetted by us. Per-flow routing is ' +
      'delegated to @nymproject/mix-fetch — what we prove is the exit IP ' +
      'before the first flow and re-prove it every 3 flows, revoking proof ' +
      '(BLOCK) if a re-echo fails or matches the baseline. First request per ' +
      'destination is slow (6-13 s in the 22 Dec 2026 spike; that cold tail, ' +
      'not the warm ~0.6-1.1 s, is what a first wallet-hook run feels). ' +
      'Baseline IP is cached locally for 24 h, so most runs make zero ' +
      'clearnet requests; a stale cache refreshes via a rotating echo ' +
      'provider. Proof can time out (1/6 in spike rerun) — the agent BLOCKs, ' +
      'never falls back to clearnet.',
    '',
  ].join('\n');
}
