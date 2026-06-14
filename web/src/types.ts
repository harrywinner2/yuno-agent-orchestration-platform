/** Frontend mirror of the backend API contract (docs/API.md). */

export type AgentStatus = 'idle' | 'running' | 'error' | 'disabled';

export type ToolKey =
  | 'web_search'
  | 'http_fetch'
  | 'calc'
  | 'file_write'
  | 'shell'
  | 'send_message';

export const TOOL_KEYS: ToolKey[] = [
  'web_search',
  'http_fetch',
  'calc',
  'file_write',
  'shell',
  'send_message',
];

export const TOOL_DESC: Record<ToolKey, string> = {
  web_search: 'web search · degrades to "no web" if unconfigured',
  http_fetch: 'outbound HTTP GET',
  calc: 'arithmetic helper',
  file_write: 'sandboxed to run workspace',
  shell: 'sandboxed, allowlisted',
  send_message: 'agent → agent bus',
};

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
  expr: string;
  task: string;
  enabled: boolean;
}

export interface InteractionRule {
  action: string;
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

export interface AgentInput {
  name: string;
  role: string;
  system_prompt: string;
  model?: string;
  status?: AgentStatus;
  tools?: ToolKey[];
  memory?: MemoryEntry[];
  skills?: Skill[];
  schedules?: Schedule[];
  rules?: InteractionRule[];
  guardrails?: Guardrails;
}

export type Verdict = 'approved' | 'rejected' | null;

export interface ToolCall {
  tool: string;
  args: unknown;
  result?: string;
  ok?: boolean;
  ms?: number;
}

export interface TurnOutput {
  text: string;
  verdict: Verdict;
  tokensIn: number;
  tokensOut: number;
  cost: number;
  toolCalls: ToolCall[];
}

// ---- Workflow graph -------------------------------------------------------

export type NodeKind = 'agent' | 'start' | 'end';
export type EdgeWhen = 'always' | 'approved' | 'rejected';

export interface WorkflowNode {
  id: string;
  agent_id: string | null;
  label: string;
  role?: string;
  kind: NodeKind;
  decision?: boolean;
  position?: { x: number; y: number };
}

export interface WorkflowEdge {
  id: string;
  from: string;
  to: string;
  when: EdgeWhen;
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

export interface Template {
  key: string;
  name: string;
  description: string;
  agents: string[];
}

// ---- Runs -----------------------------------------------------------------

export type RunStatus = 'running' | 'done' | 'failed' | 'needs_approval';

export interface Run {
  id: string;
  workflow_id: string;
  input: string;
  status: RunStatus;
  result: string | null;
  est_cost_usd: number;
  tokens_in: number;
  tokens_out: number;
  started_at: string;
  ended_at: string | null;
}

export interface Step {
  id: string;
  run_id: string;
  agent_id: string | null;
  node_id: string;
  seq: number;
  label: string;
  input: string;
  output: string;
  verdict: Verdict;
  status: string;
  tool_calls: string; // json string
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  started_at: string;
  ended_at: string | null;
}

export interface Message {
  id: string;
  run_id: string | null;
  from_agent_id: string | null;
  to_agent_id: string | null;
  channel_id: string | null;
  direction: 'agent' | 'inbound' | 'outbound';
  body: string;
  meta: string; // json string
  created_at: string;
}

export interface Channel {
  id: string;
  type: string;
  name: string;
  bound_agent_id: string | null;
  status: 'connected' | 'disconnected';
  config: string;
  created_at: string;
}

export interface Log {
  id: string;
  run_id: string | null;
  agent_id: string | null;
  level: string;
  message: string;
  created_at: string;
}

export interface Stats {
  agents: number;
  agentsRunning: number;
  activeRuns: number;
  messagesToday: number;
  costToday: number;
}

export interface Settings {
  runtime: {
    // backend reports the configured engine name (e.g. "opencode"), or false if unset
    configured: string | boolean;
    opencodeAvailable: boolean;
    directllmAvailable: boolean;
    active: string;
  };
  models: { default: string; reviewer: string };
  cost: { per1mInput: number; per1mOutput: number };
  keys: { openai: boolean; telegram: boolean };
}

export interface RunDetail extends Run {
  steps: Step[];
  messages: Message[];
  logs: Log[];
}

// ---- WebSocket events -----------------------------------------------------

export type AppEvent =
  | { type: 'hello'; at?: string }
  | { type: 'agent.status'; agentId: string; status: string }
  | { type: 'run.started'; runId: string; workflowId: string; input: string }
  | { type: 'run.step'; runId: string; step: Step }
  | { type: 'run.transition'; runId: string; from: string; to: string; when: string }
  | { type: 'run.finished'; runId: string; status: string; result?: string; cost?: number }
  | { type: 'message'; message: Message }
  | { type: 'log'; log: Log }
  | { type: 'cost'; deltaUsd: number; total: number }
  | { type: 'channel.status'; channelId: string; status: string };
