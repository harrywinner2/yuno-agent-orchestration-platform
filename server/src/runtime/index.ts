import { config } from '../config.js';
import { Logs } from '../db/repo.js';
import { DirectLLMRuntime } from './directllm.js';
import { OpenCodeRuntime } from './opencode.js';
import type { AgentRuntime } from './types.js';

export * from './types.js';

let cached: { runtime: AgentRuntime; resolvedAt: number } | null = null;
const TTL = 30_000;

/** Test/advanced hook: force a specific runtime (e.g. a deterministic fake in tests). */
let override: AgentRuntime | null = null;
export function setRuntimeOverride(rt: AgentRuntime | null) {
  override = rt;
  cached = null;
}

/**
 * Pick the active runtime. Honors RUNTIME=opencode|directllm, but if OpenCode is
 * requested and its server isn't reachable, transparently falls back to
 * DirectLLM so the platform keeps working. Result is cached briefly so we don't
 * probe on every agent turn.
 */
export async function getRuntime(): Promise<AgentRuntime> {
  if (override) return override;
  if (cached && Date.now() - cached.resolvedAt < TTL) return cached.runtime;

  const direct = new DirectLLMRuntime();
  let runtime: AgentRuntime = direct;

  if (config.runtime === 'opencode') {
    const oc = new OpenCodeRuntime();
    if (await oc.isAvailable()) {
      runtime = oc;
    } else {
      Logs.add('warn', 'OpenCode server not reachable — falling back to DirectLLM runtime.');
      runtime = direct;
    }
  }

  cached = { runtime, resolvedAt: Date.now() };
  return runtime;
}

/** For the settings screen: report what's configured vs. what's actually active. */
export async function runtimeStatus() {
  const oc = new OpenCodeRuntime();
  const direct = new DirectLLMRuntime();
  return {
    configured: config.runtime,
    opencodeAvailable: await oc.isAvailable(),
    directllmAvailable: await direct.isAvailable(),
    active: (await getRuntime()).name,
  };
}

export function clearRuntimeCache() {
  cached = null;
}
