import { Router } from 'express';
import { z } from 'zod';
import { Agents, Channels, Logs, Messages, Runs, Stats, Workflows } from '../db/repo.js';
import { runAgentTurn } from '../engine/executor.js';
import { executeWorkflow, startWorkflow } from '../engine/workflow.js';
import { reloadSchedules } from '../engine/scheduler.js';
import { applyTemplate, templateList } from '../templates/index.js';
import { runtimeStatus } from '../runtime/index.js';
import { config, hasAiKey } from '../config.js';
import { telegramEnabled } from '../channels/telegram.js';

const r = Router();
const wrap = (fn: (req: any, res: any) => Promise<void> | void) => (req: any, res: any) =>
  Promise.resolve(fn(req, res)).catch((e) => res.status(500).json({ error: e?.message ?? 'server error' }));

// ------------------------------------------------------------- schemas ----
const toolEnum = z.enum(['web_search', 'http_fetch', 'calc', 'file_write', 'shell', 'send_message']);
const agentInput = z.object({
  name: z.string().min(1),
  role: z.string().default('assistant'),
  system_prompt: z.string().default(''),
  model: z.string().default(config.defaultModel),
  status: z.enum(['idle', 'running', 'error', 'disabled']).optional(),
  tools: z.array(toolEnum).default([]),
  memory: z.array(z.object({ key: z.string(), value: z.string(), kind: z.enum(['fact', 'preference', 'note']).default('fact') })).default([]),
  skills: z.array(z.object({ name: z.string(), description: z.string().default(''), steps: z.array(z.string()).default([]) })).default([]),
  schedules: z.array(z.object({ id: z.string(), kind: z.enum(['cron', 'interval']), expr: z.string(), task: z.string(), enabled: z.boolean().default(true) })).default([]),
  rules: z.array(z.object({ action: z.string(), mode: z.enum(['auto', 'approval']) })).default([]),
  guardrails: z
    .object({ max_cost_usd: z.number().optional(), max_calls_per_run: z.number().optional(), blocked_actions: z.array(z.string()).optional() })
    .default({}),
});

// ------------------------------------------------------------- agents -----
r.get('/agents', wrap((_req, res) => res.json(Agents.list())));
r.get('/agents/:id', wrap((req, res) => {
  const a = Agents.get(req.params.id);
  return a ? res.json(a) : res.status(404).json({ error: 'not found' });
}));
r.post('/agents', wrap((req, res) => {
  const data = agentInput.partial({ role: true, system_prompt: true, model: true }).parse(req.body);
  const a = Agents.create(data as any);
  reloadSchedules();
  res.status(201).json(a);
}));
r.patch('/agents/:id', wrap((req, res) => {
  const data = agentInput.partial().parse(req.body);
  const a = Agents.update(req.params.id, data as any);
  if (!a) return res.status(404).json({ error: 'not found' });
  reloadSchedules();
  res.json(a);
}));
r.delete('/agents/:id', wrap((req, res) => {
  Agents.delete(req.params.id);
  reloadSchedules();
  res.json({ ok: true });
}));
r.post('/agents/:id/run', wrap(async (req, res) => {
  const agent = Agents.get(req.params.id);
  if (!agent) return res.status(404).json({ error: 'not found' });
  const task = z.object({ task: z.string().min(1) }).parse(req.body).task;
  if (!hasAiKey()) return res.status(400).json({ error: 'No OPENAI_API_KEY set — add it to .env to run agents.' });
  const turn = await runAgentTurn({ agent, task, label: `adhoc: ${agent.name}` });
  res.json(turn);
}));

// ----------------------------------------------------------- workflows ----
r.get('/workflows', wrap((_req, res) => res.json(Workflows.list())));
r.get('/workflows/:id', wrap((req, res) => {
  const w = Workflows.get(req.params.id);
  return w ? res.json(w) : res.status(404).json({ error: 'not found' });
}));
r.post('/workflows', wrap((req, res) => {
  const data = z
    .object({ name: z.string().min(1), description: z.string().default(''), graph: z.any().optional() })
    .parse(req.body);
  res.status(201).json(Workflows.create(data));
}));
r.patch('/workflows/:id', wrap((req, res) => {
  const data = z.object({ name: z.string().optional(), description: z.string().optional(), graph: z.any().optional(), status: z.string().optional() }).parse(req.body);
  const w = Workflows.update(req.params.id, data as any);
  return w ? res.json(w) : res.status(404).json({ error: 'not found' });
}));
r.delete('/workflows/:id', wrap((req, res) => {
  Workflows.delete(req.params.id);
  res.json({ ok: true });
}));
r.post('/workflows/:id/run', wrap((req, res) => {
  const input = z.object({ input: z.string().min(1) }).parse(req.body).input;
  if (!hasAiKey()) return res.status(400).json({ error: 'No OPENAI_API_KEY set — add it to .env to run workflows.' });
  const runId = startWorkflow(req.params.id, input);
  res.status(202).json({ runId });
}));

// ----------------------------------------------------------- templates ----
r.get('/templates', wrap((_req, res) => res.json(templateList())));
r.post('/templates/:key/load', wrap((req, res) => {
  const wf = applyTemplate(req.params.key);
  reloadSchedules();
  res.status(201).json(wf);
}));

// ---------------------------------------------------------------- runs ----
r.get('/runs', wrap((req, res) => res.json(Runs.list(req.query.workflow_id as string | undefined))));
r.get('/runs/:id', wrap((req, res) => {
  const run = Runs.get(req.params.id);
  if (!run) return res.status(404).json({ error: 'not found' });
  res.json({ ...run, steps: Runs.steps(run.id), messages: Messages.list({ run_id: run.id }), logs: Logs.list({ run_id: run.id }) });
}));

// ------------------------------------------------------------ messages ----
r.get('/messages', wrap((req, res) =>
  res.json(Messages.list({ run_id: req.query.run_id as string | undefined, channel_id: req.query.channel_id as string | undefined })),
));

// ------------------------------------------------------------ channels ----
r.get('/channels', wrap((_req, res) => res.json(Channels.list())));
r.patch('/channels/:id', wrap((req, res) => {
  const data = z.object({ bound_agent_id: z.string().nullable().optional(), name: z.string().optional() }).parse(req.body);
  if (data.bound_agent_id !== undefined) Channels.bind(req.params.id, data.bound_agent_id);
  res.json(Channels.get(req.params.id));
}));

// ---------------------------------------------------------------- logs ----
r.get('/logs', wrap((req, res) => res.json(Logs.list({ run_id: req.query.run_id as string | undefined }))));

// --------------------------------------------------------------- stats ----
r.get('/stats', wrap((_req, res) => res.json(Stats.dashboard())));

// ------------------------------------------------------------ settings ----
r.get('/settings', wrap(async (_req, res) => {
  res.json({
    runtime: await runtimeStatus(),
    models: { default: config.defaultModel, reviewer: config.reviewerModel },
    cost: { per1mInput: config.costPer1mInput, per1mOutput: config.costPer1mOutput },
    keys: { openai: hasAiKey(), telegram: telegramEnabled() }, // presence only, never the value
  });
}));

export default r;
