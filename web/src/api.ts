/** Typed REST client. All paths are relative so the same build works behind
 *  the Vite dev proxy and when served from the backend in production. */
import type {
  Agent,
  AgentInput,
  Channel,
  Log,
  Message,
  Run,
  RunDetail,
  Settings,
  Stats,
  Template,
  TurnOutput,
  Workflow,
} from './types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) {
    const msg =
      (body && typeof body === 'object' && 'error' in body
        ? String((body as { error: unknown }).error)
        : `Request failed (${res.status})`);
    throw new ApiError(res.status, msg);
  }
  return body as T;
}

const qs = (params: Record<string, string | undefined>) => {
  const entries = Object.entries(params).filter(([, v]) => v != null && v !== '');
  return entries.length ? '?' + new URLSearchParams(entries as [string, string][]).toString() : '';
};

export const api = {
  // Agents
  listAgents: () => req<Agent[]>('/agents'),
  getAgent: (id: string) => req<Agent>(`/agents/${id}`),
  createAgent: (body: AgentInput) =>
    req<Agent>('/agents', { method: 'POST', body: JSON.stringify(body) }),
  updateAgent: (id: string, body: Partial<AgentInput>) =>
    req<Agent>(`/agents/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteAgent: (id: string) =>
    req<{ ok: true }>(`/agents/${id}`, { method: 'DELETE' }),
  runAgent: (id: string, task: string) =>
    req<TurnOutput>(`/agents/${id}/run`, { method: 'POST', body: JSON.stringify({ task }) }),

  // Workflows
  listWorkflows: () => req<Workflow[]>('/workflows'),
  getWorkflow: (id: string) => req<Workflow>(`/workflows/${id}`),
  createWorkflow: (body: { name: string; description?: string; graph?: Workflow['graph'] }) =>
    req<Workflow>('/workflows', { method: 'POST', body: JSON.stringify(body) }),
  updateWorkflow: (
    id: string,
    body: Partial<{ name: string; description: string; graph: Workflow['graph']; status: string }>,
  ) => req<Workflow>(`/workflows/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteWorkflow: (id: string) =>
    req<{ ok: true }>(`/workflows/${id}`, { method: 'DELETE' }),
  runWorkflow: (id: string, input: string) =>
    req<{ runId: string }>(`/workflows/${id}/run`, { method: 'POST', body: JSON.stringify({ input }) }),

  // Templates
  listTemplates: () => req<Template[]>('/templates'),
  loadTemplate: (key: string) =>
    req<Workflow>(`/templates/${key}/load`, { method: 'POST' }),

  // Runs
  listRuns: (workflowId?: string) => req<Run[]>(`/runs${qs({ workflow_id: workflowId })}`),
  getRun: (id: string) => req<RunDetail>(`/runs/${id}`),

  // Messages / Channels / Logs / Stats / Settings
  listMessages: (filter?: { run_id?: string; channel_id?: string }) =>
    req<Message[]>(`/messages${qs(filter ?? {})}`),
  listChannels: () => req<Channel[]>('/channels'),
  updateChannel: (id: string, body: { bound_agent_id?: string | null; name?: string }) =>
    req<Channel>(`/channels/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  listLogs: (runId?: string) => req<Log[]>(`/logs${qs({ run_id: runId })}`),
  getStats: () => req<Stats>('/stats'),
  getSettings: () => req<Settings>('/settings'),
};
