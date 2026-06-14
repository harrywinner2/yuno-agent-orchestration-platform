import { costOf } from '../config.js';
import { Agents, Logs, Messages, Runs, Workflows } from '../db/repo.js';
import { bus } from '../events.js';
import { runAgentTurn } from './executor.js';
import type { WorkflowGraph, WorkflowNode } from '../types.js';

const MAX_STEPS = 16; // hard stop so feedback loops can't run forever
const MAX_VISITS_PER_NODE = 4;

function findStart(graph: WorkflowGraph): WorkflowNode | undefined {
  const start = graph.nodes.find((n) => n.kind === 'start');
  if (start) return start;
  // else: first node with no incoming edge
  const hasIncoming = new Set(graph.edges.map((e) => e.to));
  return graph.nodes.find((n) => !hasIncoming.has(n.id)) ?? graph.nodes[0];
}

function outgoing(graph: WorkflowGraph, nodeId: string) {
  return graph.edges.filter((e) => e.from === nodeId);
}

function compose(prevName: string, payload: string, goal: string, node: WorkflowNode, isFeedback: boolean): string {
  if (prevName === 'User') return goal;
  if (node.decision)
    return (
      `Review the work below from ${prevName} against the goal.\n\n` +
      `GOAL:\n${goal}\n\nWORK TO REVIEW:\n${payload}\n\n` +
      `Reply starting with exactly "VERDICT: APPROVED" or "VERDICT: REJECTED", then give specific, actionable feedback.`
    );
  if (isFeedback)
    return `Revise your previous work based on this feedback from ${prevName}:\n\n${payload}\n\nOriginal goal:\n${goal}`;
  return `Message from ${prevName}:\n${payload}\n\nOriginal goal:\n${goal}`;
}

/**
 * Execute a workflow run. Walks the graph from the start node; each agent node
 * runs a turn, the output is handed to the next node as an inter-agent message
 * (persisted), and reviewer (decision) nodes steer the next edge via their
 * approved/rejected verdict — which is what makes the Coder→Reviewer→(reject)
 * →Coder / (approve)→Deployer loop configurable rather than hardcoded.
 */
async function runLoop(run: any, wf: NonNullable<ReturnType<typeof Workflows.get>>, runInput: string): Promise<string> {
  const graph = wf.graph;
  Workflows.update(wf.id, { status: 'running' });
  bus.emitEvent({ type: 'run.started', runId: run.id, workflowId: wf.id, input: runInput });
  Logs.add('info', `Run started for "${wf.name}"`, { run_id: run.id });

  let totalIn = 0;
  let totalOut = 0;
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const visits = new Map<string, number>();

  let current = findStart(graph);
  let payload = runInput;
  let prevName = 'User';
  let prevAgentId: string | null = null;
  let prevRejected = false;
  let seq = 0;
  let finalText = '';
  let status = 'done';

  try {
    while (current && seq < MAX_STEPS) {
      if (current.kind === 'start') {
        const next = outgoing(graph, current.id)[0];
        current = next ? nodeById.get(next.to) : undefined;
        continue;
      }
      if (current.kind === 'end') break;

      const visited = (visits.get(current.id) ?? 0) + 1;
      visits.set(current.id, visited);
      if (visited > MAX_VISITS_PER_NODE) {
        Logs.add('warn', `Node ${current.label} hit visit cap — stopping to avoid an infinite loop.`, { run_id: run.id });
        break;
      }

      const agent = current.agent_id ? Agents.get(current.agent_id) : undefined;
      if (!agent) {
        Logs.add('error', `Node "${current.label}" has no bound agent — skipping.`, { run_id: run.id });
        const next = outgoing(graph, current.id)[0];
        current = next ? nodeById.get(next.to) : undefined;
        continue;
      }

      // record the inter-agent handoff message (Agent A -> Agent B)
      if (prevAgentId) {
        Messages.add({
          run_id: run.id,
          from_agent_id: prevAgentId,
          to_agent_id: agent.id,
          direction: 'agent',
          body: payload,
          meta: { handoff: true, rejected: prevRejected },
        });
      }

      const task = compose(prevName, payload, runInput, current, prevRejected && !current.decision);
      const turn = await runAgentTurn({
        agent,
        task,
        runId: run.id,
        nodeId: current.id,
        seq: seq++,
        label: current.label,
        expectVerdict: !!current.decision,
      });
      totalIn += turn.tokensIn;
      totalOut += turn.tokensOut;
      bus.emitEvent({ type: 'cost', deltaUsd: turn.cost, total: costOf(totalIn, totalOut) });

      payload = turn.text;
      finalText = turn.text;
      prevName = agent.name;
      prevAgentId = agent.id;

      // choose the next edge
      const edges = outgoing(graph, current.id);
      let chosen;
      if (current.decision) {
        const verdict = turn.verdict ?? 'approved';
        prevRejected = verdict === 'rejected';
        chosen = edges.find((e) => e.when === verdict) ?? edges.find((e) => e.when === 'always');
      } else {
        prevRejected = false;
        chosen = edges.find((e) => e.when === 'always') ?? edges[0];
      }

      if (!chosen) {
        // no outgoing edge -> this node's output is the conclusion
        break;
      }
      bus.emitEvent({ type: 'run.transition', runId: run.id, from: current.id, to: chosen.to, when: chosen.when });
      Logs.add('info', `Transition ${current.label} → ${nodeById.get(chosen.to)?.label ?? chosen.to} (${chosen.when})`, {
        run_id: run.id,
      });
      current = nodeById.get(chosen.to);
    }
  } catch (e: any) {
    status = 'failed';
    finalText = `Run failed: ${e?.message ?? e}`;
    Logs.add('error', finalText, { run_id: run.id });
  }

  const cost = costOf(totalIn, totalOut);
  Runs.finish(run.id, status, finalText, totalIn, totalOut, cost);
  Workflows.update(wf.id, { status: 'idle' });
  bus.emitEvent({ type: 'run.finished', runId: run.id, status, result: finalText, cost });
  Logs.add('info', `Run ${status} — est. cost $${cost.toFixed(4)}`, { run_id: run.id });
  return run.id;
}

/** Awaitable: run the whole workflow to completion and return the run id (used by tests). */
export async function executeWorkflow(workflowId: string, runInput: string): Promise<string> {
  const wf = Workflows.get(workflowId);
  if (!wf) throw new Error('workflow not found');
  const run = Runs.create(workflowId, runInput);
  return runLoop(run, wf, runInput);
}

/** Fire-and-forget: create the run, return its id immediately, execute in the background (used by the API). */
export function startWorkflow(workflowId: string, runInput: string): string {
  const wf = Workflows.get(workflowId);
  if (!wf) throw new Error('workflow not found');
  const run = Runs.create(workflowId, runInput);
  runLoop(run, wf, runInput).catch((e) => Logs.add('error', `Run crashed: ${e?.message ?? e}`, { run_id: run.id }));
  return run.id;
}
