import { costOf } from '../config.js';
import { Agents, Logs, Runs, Messages } from '../db/repo.js';
import { getRuntime } from '../runtime/index.js';
import { resolveTools, type ToolContext } from '../runtime/tools.js';
import type { Agent, ToolKey } from '../types.js';

export interface TurnInput {
  agent: Agent;
  task: string;
  runId?: string;
  nodeId?: string;
  seq?: number;
  label?: string;
  history?: { role: 'user' | 'assistant' | 'system'; content: string }[];
  /** reviewer-style nodes parse a verdict from the output. */
  expectVerdict?: boolean;
}

export interface TurnOutput {
  text: string;
  verdict: 'approved' | 'rejected' | null;
  tokensIn: number;
  tokensOut: number;
  cost: number;
  toolCalls: any[];
}

function parseVerdict(text: string): 'approved' | 'rejected' | null {
  const m = text.match(/VERDICT:\s*(APPROVED|REJECTED)/i);
  if (m) return m[1].toLowerCase() === 'approved' ? 'approved' : 'rejected';
  // fallback heuristics
  if (/\bapproved?\b/i.test(text) && !/\breject/i.test(text)) return 'approved';
  if (/\breject(ed)?\b/i.test(text)) return 'rejected';
  return null;
}

/**
 * Run one agent turn: apply guardrails + interaction rules, inject memory/skills,
 * call the active runtime with the allowlisted tools, persist a run_step, track
 * cost, and (for reviewer nodes) parse an approved/rejected verdict.
 */
export async function runAgentTurn(input: TurnInput): Promise<TurnOutput> {
  const { agent } = input;
  const runtime = await getRuntime();

  // ---- guardrails + interaction rules -> effective tool allowlist ----
  const blocked = new Set<string>(agent.guardrails.blocked_actions ?? []);
  // approval-mode actions are withheld from autonomous turns (capability still
  // configured & shown in the UI; surfaced here as a deliberate scope choice).
  for (const r of agent.rules ?? []) if (r.mode === 'approval') blocked.add(r.action);
  const tools = resolveTools(agent.tools as ToolKey[], [...blocked]);
  const maxToolCalls = agent.guardrails.max_calls_per_run ?? 6;

  const toolContext: ToolContext = {
    runId: input.runId,
    agentId: agent.id,
    agentName: agent.name,
    sendMessage: async (to: string, body: string) => {
      const recipient = Agents.list().find((a) => a.name.toLowerCase() === to.toLowerCase());
      Messages.add({
        run_id: input.runId ?? null,
        from_agent_id: agent.id,
        to_agent_id: recipient?.id ?? null,
        direction: 'agent',
        body,
        meta: { via: 'send_message', to },
      });
      Logs.add('info', `${agent.name} → ${to}: ${body.slice(0, 120)}`, { run_id: input.runId, agent_id: agent.id });
    },
  };

  Agents.setStatus(agent.id, 'running');
  Logs.add('info', `${agent.name} started: ${input.task.slice(0, 120)}`, { run_id: input.runId, agent_id: agent.id });

  let out: TurnOutput;
  try {
    const result = await runtime.run({
      agent,
      task: input.task,
      history: input.history,
      tools,
      toolContext,
      maxToolCalls,
    });
    const cost = costOf(result.tokensIn, result.tokensOut);
    const verdict = input.expectVerdict ? parseVerdict(result.text) : null;
    out = {
      text: result.text,
      verdict,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      cost,
      toolCalls: result.toolCalls,
    };

    if (input.runId) {
      Runs.addStep({
        run_id: input.runId,
        agent_id: agent.id,
        node_id: input.nodeId ?? null,
        seq: input.seq ?? 0,
        label: input.label ?? agent.name,
        input: input.task,
        output: result.text,
        verdict,
        status: 'done',
        tool_calls: result.toolCalls,
        tokens_in: result.tokensIn,
        tokens_out: result.tokensOut,
        cost_usd: cost,
      });
    }

    // persist any guardrail cost breach as a warning
    const capUsd = agent.guardrails.max_cost_usd;
    if (capUsd && cost > capUsd) {
      Logs.add('warn', `${agent.name} turn cost $${cost.toFixed(4)} exceeded guardrail $${capUsd}`, {
        run_id: input.runId,
        agent_id: agent.id,
      });
    }

    Agents.setStatus(agent.id, 'idle');
    Logs.add('info', `${agent.name} finished${verdict ? ` (verdict: ${verdict})` : ''}`, {
      run_id: input.runId,
      agent_id: agent.id,
    });
    return out;
  } catch (e: any) {
    Agents.setStatus(agent.id, 'error');
    Logs.add('error', `${agent.name} failed: ${e?.message ?? e}`, { run_id: input.runId, agent_id: agent.id });
    throw e;
  }
}
