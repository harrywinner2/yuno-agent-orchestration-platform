import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { resetDb } from '../src/db/index.js';
import { Agents, Workflows, Runs, Messages } from '../src/db/repo.js';
import { setRuntimeOverride } from '../src/runtime/index.js';
import { executeWorkflow } from '../src/engine/workflow.js';
import type { AgentRuntime, RunInput } from '../src/runtime/types.js';
import type { RunResult } from '../src/types.js';

/**
 * Deterministic fake runtime: the Reviewer rejects on its first pass and approves
 * on the second, so we can assert the reject→feedback loop actually fires and the
 * Coder runs twice — without needing a live model.
 */
class FakeRuntime implements AgentRuntime {
  name = 'fake';
  reviewerCalls = 0;
  coderCalls = 0;
  async isAvailable() {
    return true;
  }
  async run(input: RunInput): Promise<RunResult> {
    const role = input.agent.role.toLowerCase();
    let text = 'ok';
    if (role === 'coder') {
      this.coderCalls++;
      text = `def add(a,b): return a+b  # version ${this.coderCalls}`;
    } else if (role === 'reviewer') {
      this.reviewerCalls++;
      text =
        this.reviewerCalls === 1
          ? 'VERDICT: REJECTED — missing input validation, add a guard.'
          : 'VERDICT: APPROVED — looks correct and complete.';
    } else if (role === 'deployer') {
      text = 'Deployed v1 to https://example.test/app — build green.';
    }
    return { text, toolCalls: [], tokensIn: 10, tokensOut: 20, engine: this.name };
  }
}

describe('workflow execution with feedback loop (critical path)', () => {
  let fake: FakeRuntime;

  beforeEach(() => {
    resetDb();
    fake = new FakeRuntime();
    setRuntimeOverride(fake);
  });
  afterAll(() => setRuntimeOverride(null));

  it('runs Coder→Reviewer→Deployer, loops back on reject, then completes', async () => {
    const coder = Agents.create({ name: 'Atlas', role: 'Coder' });
    const reviewer = Agents.create({ name: 'Sentinel', role: 'Reviewer' });
    const deployer = Agents.create({ name: 'Forge', role: 'Deployer' });

    const wf = Workflows.create({
      name: 'Dev Pipeline',
      graph: {
        nodes: [
          { id: 'start', agent_id: null, label: 'Start', kind: 'start' },
          { id: 'coder', agent_id: coder.id, label: 'Coder', kind: 'agent' },
          { id: 'reviewer', agent_id: reviewer.id, label: 'Reviewer', kind: 'agent', decision: true },
          { id: 'deployer', agent_id: deployer.id, label: 'Deployer', kind: 'agent' },
          { id: 'end', agent_id: null, label: 'End', kind: 'end' },
        ],
        edges: [
          { id: 'e0', from: 'start', to: 'coder', when: 'always' },
          { id: 'e1', from: 'coder', to: 'reviewer', when: 'always' },
          { id: 'e2', from: 'reviewer', to: 'coder', when: 'rejected' },
          { id: 'e3', from: 'reviewer', to: 'deployer', when: 'approved' },
          { id: 'e4', from: 'deployer', to: 'end', when: 'always' },
        ],
      },
    });

    const runId = await executeWorkflow(wf.id, 'Write an add(a,b) function.');
    const run = Runs.get(runId);

    expect(run.status).toBe('done');
    // reject loop fired: coder ran twice, reviewer ran twice
    expect(fake.coderCalls).toBe(2);
    expect(fake.reviewerCalls).toBe(2);
    // final conclusion came from the deployer
    expect(run.result).toMatch(/Deployed/);

    // steps recorded in order, with a rejected then approved verdict
    const steps = Runs.steps(runId);
    const verdicts = steps.filter((s: any) => s.verdict).map((s: any) => s.verdict);
    expect(verdicts).toEqual(['rejected', 'approved']);
    expect(steps.length).toBeGreaterThanOrEqual(5); // coder, reviewer, coder, reviewer, deployer

    // inter-agent handoff messages were persisted
    const msgs = Messages.list({ run_id: runId });
    expect(msgs.length).toBeGreaterThanOrEqual(3);
    expect(msgs.some((m: any) => JSON.parse(m.meta).handoff)).toBe(true);
  });
});
