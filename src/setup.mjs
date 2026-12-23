// Shared live-run setup: gateway selection + baseline cache.
// Used by src/cli.mjs (demo/guard) and scripts/spike.mjs.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GATEWAY_ALLOWLIST } from './config.mjs';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SETUP_TIMEOUT_MS = Number(process.env.SETUP_TIMEOUT_MS || 120_000);

/** Select one allowlisted gateway (starting point rotates across
 *  runs), pinned for the session, with a setup-timeout race so a
 *  hanging gateway fails closed into the next candidate. */
export async function setupWithRotation(setupMixTunnel) {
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

// Baseline IP cache (local only, gitignored): most runs then make zero
// clearnet requests. Contains our own IP — never commit it.
export function fileBaselineCache() {
  const dir = join(root, '.cache');
  const file = join(dir, 'baseline.json');
  return {
    read() {
      try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; }
      catch { return null; }
    },
    write(entry) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(file, JSON.stringify(entry));
    },
  };
}
