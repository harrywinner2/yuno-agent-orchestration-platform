import type { Agent, RunResult } from '../types.js';
import type { ToolContext, ToolDef } from './tools.js';

export interface RunInput {
  agent: Agent;
  /** The task / incoming message the agent must act on. */
  task: string;
  /** Prior conversation turns (role/content), optional. */
  history?: { role: 'user' | 'assistant' | 'system'; content: string }[];
  tools: ToolDef[];
  toolContext: ToolContext;
  /** Cap on tool-call iterations (from guardrails). */
  maxToolCalls?: number;
  onEvent?: (e: { kind: string; data: any }) => void;
}

export interface AgentRuntime {
  /** Identifier shown in the UI / run records. */
  name: string;
  /** Whether this runtime can actually run right now. */
  isAvailable(): Promise<boolean>;
  run(input: RunInput): Promise<RunResult>;
}
