/** Shared domain types for the whole backend. */

export type AgentStatus = 'idle' | 'running' | 'error' | 'disabled';
export type ToolKey =
  | 'web_search'
  | 'http_fetch'
  | 'calc'
  | 'file_write'
  | 'shell'
  | 'send_message';

export interface MemoryEntry {
  key: string;
  value: string;
  kind: 'fact' | 'preference' | 'note';
}

export interface Skill {
  name: string;
  description: string;
  steps: string[];
}

export interface Schedule {
  id: string;
  kind: 'cron' | 'interval';
  expr: string; // cron expression, or seconds for interval
  task: string; // the prompt the schedule wakes the agent with
  enabled: boolean;
}

export interface InteractionRule {
  action: ToolKey | string;
  mode: 'auto' | 'approval';
}

export interface Guardrails {
  max_cost_usd?: number;
  max_calls_per_run?: number;
  blocked_actions?: string[];
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  system_prompt: string;
  model: string;
  status: AgentStatus;
  tools: ToolKey[];
  memory: MemoryEntry[];
  skills: Skill[];
  schedules: Schedule[];
  rules: InteractionRule[];
  guardrails: Guardrails;
  created_at: string;
  updated_at: string;
}

// ---- Workflow graph -------------------------------------------------------

export interface WorkflowNode {
  id: string;
  agent_id: string | null;
  /** Free label; for templates we also store the role so a template can bind by role. */
  label: string;
  role?: string;
  kind: 'agent' | 'start' | 'end';
  /** Reviewer nodes emit an approved/rejected verdict that drives conditional edges. */
  decision?: boolean;
  position?: { x: number; y: number };
}

export type EdgeCondition = 'always' | 'approved' | 'rejected';

export interface WorkflowEdge {
  id: string;
  from: string; // node id
  to: string; // node id
  when: EdgeCondition;
  label?: string;
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface Workflow {
  id: string;
  name: string;
  description: string;
  graph: WorkflowGraph;
  status: string;
  created_at: string;
  updated_at: string;
}

// ---- Runtime --------------------------------------------------------------

export interface ToolCallRecord {
  tool: string;
  args: unknown;
  result: string;
  ok: boolean;
  ms: number;
}

export interface RunResult {
  text: string;
  toolCalls: ToolCallRecord[];
  tokensIn: number;
  tokensOut: number;
  engine: string;
}
