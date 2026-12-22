// GuardedTransport — the fail-closed core.
//
// Invariant: a product flow can ONLY be sent via mixFetch, and only after
// tunnel proof (mixnet echo IP !== clearnet baseline IP). There is no
// clearnet code path for product flows at all: if proof fails, times out,
// or a mixnet request errors, the flow is BLOCKED and logged — never
// retried over clearnet. counts().productClearnet must always be 0;
// the routing report asserts it.
export class BlockedError extends Error {
  constructor(flow, reason) {
    super(`BLOCK ${flow}: ${reason}`);
    this.name = 'BlockedError';
    this.flow = flow;
  }
}

export class GuardedTransport {
  /**
   * @param {object} deps injectable for offline tests
   * @param {Function} deps.mixFetch  drop-in fetch routed via Nym mixnet
   * @param {Function} deps.clearFetch plain fetch, baseline echo ONLY
   * @param {string} deps.echoUrl
   */
  constructor({ mixFetch, clearFetch = fetch, echoUrl }) {
    if (typeof mixFetch !== 'function') throw new TypeError('mixFetch required');
    this.mixFetch = mixFetch;
    this.clearFetch = clearFetch;
    this.echoUrl = echoUrl;
    this.proven = false;
    this.mixnetExitIp = null;
    this.clearnetBaselineIp = null;
    this.log = []; // {flow, transport, ms, status?, bytes?, ip?, error?}
  }

  counts() {
    const n = (t) => this.log.filter((l) => l.transport === t).length;
    return {
      mixnet: n('mixnet'),
      baselineClearnet: n('baseline-clearnet'),
      productClearnet: n('product-clearnet'),
      blocked: n('blocked'),
    };
  }

  /** Labelled baseline only — never a product flow. */
  async baselineEcho(timeoutMs = 30_000) {
    const t = performance.now();
    const res = await this.clearFetch(this.echoUrl, { signal: AbortSignal.timeout(timeoutMs) });
    const body = await res.text();
    const ms = Math.round(performance.now() - t);
    this.clearnetBaselineIp = JSON.parse(body).ip;
    this.log.push({ flow: 'F1-echo-baseline', transport: 'baseline-clearnet', ms, status: res.status, ip: this.clearnetBaselineIp });
    return { ms, status: res.status, ip: this.clearnetBaselineIp };
  }

  /** Echo via mixnet; proven only if exit IP differs from baseline. */
  async proveTunnel(timeoutMs = 90_000) {
    const t = performance.now();
    try {
      const res = await this.mixFetch(this.echoUrl, { signal: AbortSignal.timeout(timeoutMs) });
      const body = await res.text();
      const ms = Math.round(performance.now() - t);
      const ip = JSON.parse(body).ip;
      this.mixnetExitIp = ip;
      this.proven = Boolean(res.ok && ip && this.clearnetBaselineIp && ip !== this.clearnetBaselineIp);
      this.log.push({ flow: 'F1-echo-proof', transport: 'mixnet', ms, status: res.status, ip, proven: this.proven });
      return { ms, status: res.status, ip, proven: this.proven };
    } catch (e) {
      const ms = Math.round(performance.now() - t);
      this.proven = false;
      this.log.push({ flow: 'F1-echo-proof', transport: 'mixnet', ms, error: String(e?.message || e) });
      return { ms, error: String(e?.message || e), proven: false };
    }
  }

  /** The only way product flows leave the process. Fail-closed. */
  async guardedFetch(flow, url, init = {}, timeoutMs = 60_000) {
    if (!this.proven) {
      this.log.push({ flow, transport: 'blocked', ms: 0, error: 'BLOCK: tunnel not proven (fail-closed, no clearnet fallback)' });
      throw new BlockedError(flow, 'tunnel not proven (fail-closed, no clearnet fallback)');
    }
    const t = performance.now();
    try {
      const res = await this.mixFetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      const text = await res.text();
      const ms = Math.round(performance.now() - t);
      this.log.push({ flow, transport: 'mixnet', ms, status: res.status, bytes: text.length });
      return { ms, status: res.status, text };
    } catch (e) {
      const ms = Math.round(performance.now() - t);
      this.log.push({ flow, transport: 'mixnet', ms, error: String(e?.message || e) });
      throw new BlockedError(flow, `mixnet request failed (${e?.message || e}) — no clearnet retry`);
    }
  }

  /** Revoke proof (e.g. after a failed health echo). Next flow BLOCKs. */
  revokeProof(reason = 'proof revoked') {
    this.proven = false;
    this.log.push({ flow: 'proof-revoked', transport: 'blocked', ms: 0, error: reason });
  }
}
