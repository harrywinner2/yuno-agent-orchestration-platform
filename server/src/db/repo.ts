import { nanoid } from 'nanoid';
import { db } from './index.js';
import { bus } from '../events.js';
import type { Agent, Workflow, WorkflowGraph } from '../types.js';

const id = (prefix: string) => `${prefix}_${nanoid(10)}`;
const J = (v: unknown) => JSON.stringify(v ?? null);
const P = <T>(s: unknown, fallback: T): T => {
  try {
    return s == null ? fallback : (JSON.parse(String(s)) as T);
  } catch {
    return fallback;
  }
};

// ---------------------------------------------------------------- Agents ----

function rowToAgent(r: any): Agent {
  return {
    id: r.id,
    name: r.name,
    role: r.role,
    system_prompt: r.system_prompt,
    model: r.model,
    status: r.status,
    tools: P(r.tools, []),
    memory: P(r.memory, []),
    skills: P(r.skills, []),
    schedules: P(r.schedules, []),
    rules: P(r.rules, []),
    guardrails: P(r.guardrails, {}),
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export const Agents = {
  list(): Agent[] {
    return db.prepare('SELECT * FROM agent ORDER BY created_at DESC').all().map(rowToAgent);
  },
  get(agentId: string): Agent | undefined {
    const r = db.prepare('SELECT * FROM agent WHERE id = ?').get(agentId);
    return r ? rowToAgent(r) : undefined;
  },
  create(input: Partial<Agent>): Agent {
    const aid = input.id ?? id('agt');
    db.prepare(
      `INSERT INTO agent (id,name,role,system_prompt,model,status,tools,memory,skills,schedules,rules,guardrails)
       VALUES (@id,@name,@role,@system_prompt,@model,@status,@tools,@memory,@skills,@schedules,@rules,@guardrails)`,
    ).run({
      id: aid,
      name: input.name ?? 'Untitled agent',
      role: input.role ?? 'assistant',
      system_prompt: input.system_prompt ?? '',
      model: input.model ?? 'gpt-4o-mini',
      status: input.status ?? 'idle',
      tools: J(input.tools ?? []),
      memory: J(input.memory ?? []),
      skills: J(input.skills ?? []),
      schedules: J(input.schedules ?? []),
      rules: J(input.rules ?? []),
      guardrails: J(input.guardrails ?? {}),
    });
    return this.get(aid)!;
  },
  update(agentId: string, patch: Partial<Agent>): Agent | undefined {
    const cur = this.get(agentId);
    if (!cur) return undefined;
    const next = { ...cur, ...patch };
    db.prepare(
      `UPDATE agent SET name=@name,role=@role,system_prompt=@system_prompt,model=@model,status=@status,
        tools=@tools,memory=@memory,skills=@skills,schedules=@schedules,rules=@rules,guardrails=@guardrails,
        updated_at=datetime('now') WHERE id=@id`,
    ).run({
      id: agentId,
      name: next.name,
      role: next.role,
      system_prompt: next.system_prompt,
      model: next.model,
      status: next.status,
      tools: J(next.tools),
      memory: J(next.memory),
      skills: J(next.skills),
      schedules: J(next.schedules),
      rules: J(next.rules),
      guardrails: J(next.guardrails),
    });
    return this.get(agentId);
  },
  setStatus(agentId: string, status: string) {
    db.prepare(`UPDATE agent SET status=?, updated_at=datetime('now') WHERE id=?`).run(status, agentId);
    bus.emitEvent({ type: 'agent.status', agentId, status });
  },
  delete(agentId: string) {
    db.prepare('DELETE FROM agent WHERE id = ?').run(agentId);
  },
};

// ------------------------------------------------------------- Workflows ----

function rowToWorkflow(r: any): Workflow {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    graph: P<WorkflowGraph>(r.graph, { nodes: [], edges: [] }),
    status: r.status,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export const Workflows = {
  list(): Workflow[] {
    return db.prepare('SELECT * FROM workflow ORDER BY created_at DESC').all().map(rowToWorkflow);
  },
  get(wid: string): Workflow | undefined {
    const r = db.prepare('SELECT * FROM workflow WHERE id = ?').get(wid);
    return r ? rowToWorkflow(r) : undefined;
  },
  create(input: Partial<Workflow>): Workflow {
    const wid = input.id ?? id('wf');
    db.prepare(
      `INSERT INTO workflow (id,name,description,graph,status) VALUES (?,?,?,?,?)`,
    ).run(wid, input.name ?? 'Untitled workflow', input.description ?? '', J(input.graph ?? { nodes: [], edges: [] }), input.status ?? 'idle');
    return this.get(wid)!;
  },
  update(wid: string, patch: Partial<Workflow>): Workflow | undefined {
    const cur = this.get(wid);
    if (!cur) return undefined;
    const next = { ...cur, ...patch };
    db.prepare(
      `UPDATE workflow SET name=?, description=?, graph=?, status=?, updated_at=datetime('now') WHERE id=?`,
    ).run(next.name, next.description, J(next.graph), next.status, wid);
    return this.get(wid);
  },
  delete(wid: string) {
    db.prepare('DELETE FROM workflow WHERE id = ?').run(wid);
  },
};

// ------------------------------------------------------------------ Runs ----

export const Runs = {
  create(workflowId: string, input: string) {
    const rid = id('run');
    db.prepare(`INSERT INTO workflow_run (id,workflow_id,input,status) VALUES (?,?,?,'running')`).run(rid, workflowId, input);
    return this.get(rid)!;
  },
  get(rid: string): any {
    return db.prepare('SELECT * FROM workflow_run WHERE id = ?').get(rid);
  },
  list(workflowId?: string): any[] {
    if (workflowId)
      return db.prepare('SELECT * FROM workflow_run WHERE workflow_id=? ORDER BY started_at DESC').all(workflowId);
    return db.prepare('SELECT * FROM workflow_run ORDER BY started_at DESC LIMIT 100').all();
  },
  finish(rid: string, status: string, result: string, tokensIn: number, tokensOut: number, cost: number) {
    db.prepare(
      `UPDATE workflow_run SET status=?, result=?, tokens_in=?, tokens_out=?, est_cost_usd=?, ended_at=datetime('now') WHERE id=?`,
    ).run(status, result, tokensIn, tokensOut, cost, rid);
  },
  steps(rid: string): any[] {
    return db.prepare('SELECT * FROM run_step WHERE run_id=? ORDER BY seq ASC').all(rid);
  },
  addStep(step: {
    run_id: string;
    agent_id?: string | null;
    node_id?: string | null;
    seq: number;
    label: string;
    input: string;
    output: string;
    verdict?: string | null;
    status: string;
    tool_calls?: unknown;
    tokens_in?: number;
    tokens_out?: number;
    cost_usd?: number;
  }) {
    const sid = id('step');
    db.prepare(
      `INSERT INTO run_step (id,run_id,agent_id,node_id,seq,label,input,output,verdict,status,tool_calls,tokens_in,tokens_out,cost_usd,ended_at)
       VALUES (@id,@run_id,@agent_id,@node_id,@seq,@label,@input,@output,@verdict,@status,@tool_calls,@tokens_in,@tokens_out,@cost_usd,datetime('now'))`,
    ).run({
      id: sid,
      run_id: step.run_id,
      agent_id: step.agent_id ?? null,
      node_id: step.node_id ?? null,
      seq: step.seq,
      label: step.label,
      input: step.input,
      output: step.output,
      verdict: step.verdict ?? null,
      status: step.status,
      tool_calls: J(step.tool_calls ?? []),
      tokens_in: step.tokens_in ?? 0,
      tokens_out: step.tokens_out ?? 0,
      cost_usd: step.cost_usd ?? 0,
    });
    const row = db.prepare('SELECT * FROM run_step WHERE id=?').get(sid);
    bus.emitEvent({ type: 'run.step', runId: step.run_id, step: row });
    return row;
  },
};

// -------------------------------------------------------------- Messages ----

export const Messages = {
  add(m: {
    run_id?: string | null;
    from_agent_id?: string | null;
    to_agent_id?: string | null;
    channel_id?: string | null;
    direction?: 'agent' | 'inbound' | 'outbound';
    body: string;
    meta?: unknown;
  }) {
    const mid = id('msg');
    db.prepare(
      `INSERT INTO message (id,run_id,from_agent_id,to_agent_id,channel_id,direction,body,meta)
       VALUES (@id,@run_id,@from_agent_id,@to_agent_id,@channel_id,@direction,@body,@meta)`,
    ).run({
      id: mid,
      run_id: m.run_id ?? null,
      from_agent_id: m.from_agent_id ?? null,
      to_agent_id: m.to_agent_id ?? null,
      channel_id: m.channel_id ?? null,
      direction: m.direction ?? 'agent',
      body: m.body,
      meta: J(m.meta ?? {}),
    });
    const row = db.prepare('SELECT * FROM message WHERE id=?').get(mid);
    bus.emitEvent({ type: 'message', message: row });
    return row;
  },
  list(filter: { run_id?: string; channel_id?: string; limit?: number } = {}): any[] {
    const limit = filter.limit ?? 200;
    if (filter.run_id)
      return db.prepare('SELECT * FROM message WHERE run_id=? ORDER BY created_at ASC').all(filter.run_id);
    if (filter.channel_id)
      return db
        .prepare('SELECT * FROM message WHERE channel_id=? ORDER BY created_at ASC LIMIT ?')
        .all(filter.channel_id, limit);
    return db.prepare('SELECT * FROM message ORDER BY created_at DESC LIMIT ?').all(limit);
  },
};

// --------------------------------------------------------------- Channels ---

export const Channels = {
  list(): any[] {
    return db.prepare('SELECT * FROM channel ORDER BY created_at DESC').all().map((r: any) => ({
      ...r,
      config: P(r.config, {}),
    }));
  },
  get(cid: string): any {
    const r: any = db.prepare('SELECT * FROM channel WHERE id=?').get(cid);
    return r ? { ...r, config: P(r.config, {}) } : undefined;
  },
  byType(type: string): any {
    const r: any = db.prepare('SELECT * FROM channel WHERE type=? LIMIT 1').get(type);
    return r ? { ...r, config: P(r.config, {}) } : undefined;
  },
  upsert(input: { id?: string; type: string; name: string; bound_agent_id?: string | null; status?: string; config?: unknown }) {
    const existing = this.byType(input.type);
    if (existing) {
      db.prepare(
        `UPDATE channel SET name=?, bound_agent_id=?, status=?, config=? WHERE id=?`,
      ).run(input.name, input.bound_agent_id ?? existing.bound_agent_id ?? null, input.status ?? existing.status, J(input.config ?? existing.config), existing.id);
      return this.get(existing.id);
    }
    const cid = input.id ?? id('chan');
    db.prepare(
      `INSERT INTO channel (id,type,name,bound_agent_id,status,config) VALUES (?,?,?,?,?,?)`,
    ).run(cid, input.type, input.name, input.bound_agent_id ?? null, input.status ?? 'disconnected', J(input.config ?? {}));
    return this.get(cid);
  },
  setStatus(cid: string, status: string) {
    db.prepare('UPDATE channel SET status=? WHERE id=?').run(status, cid);
    bus.emitEvent({ type: 'channel.status', channelId: cid, status });
  },
  bind(cid: string, agentId: string | null) {
    db.prepare('UPDATE channel SET bound_agent_id=? WHERE id=?').run(agentId, cid);
  },
};

// ------------------------------------------------------------------ Logs ----

export const Logs = {
  add(level: string, message: string, ctx: { run_id?: string | null; agent_id?: string | null } = {}) {
    const lid = id('log');
    db.prepare(`INSERT INTO log (id,run_id,agent_id,level,message) VALUES (?,?,?,?,?)`).run(
      lid,
      ctx.run_id ?? null,
      ctx.agent_id ?? null,
      level,
      message,
    );
    const row = db.prepare('SELECT * FROM log WHERE id=?').get(lid);
    bus.emitEvent({ type: 'log', log: row });
    return row;
  },
  list(filter: { run_id?: string; limit?: number } = {}): any[] {
    const limit = filter.limit ?? 200;
    if (filter.run_id) return db.prepare('SELECT * FROM log WHERE run_id=? ORDER BY created_at ASC').all(filter.run_id);
    return db.prepare('SELECT * FROM log ORDER BY created_at DESC LIMIT ?').all(limit);
  },
};

// ----------------------------------------------------------------- Stats ----

export const Stats = {
  dashboard() {
    const agents = db.prepare('SELECT COUNT(*) c FROM agent').get() as any;
    const online = db.prepare(`SELECT COUNT(*) c FROM agent WHERE status='running'`).get() as any;
    const activeRuns = db.prepare(`SELECT COUNT(*) c FROM workflow_run WHERE status='running'`).get() as any;
    const msgsToday = db
      .prepare(`SELECT COUNT(*) c FROM message WHERE created_at >= datetime('now','start of day')`)
      .get() as any;
    const costToday = db
      .prepare(`SELECT COALESCE(SUM(est_cost_usd),0) s FROM workflow_run WHERE started_at >= datetime('now','start of day')`)
      .get() as any;
    return {
      agents: agents.c,
      agentsRunning: online.c,
      activeRuns: activeRuns.c,
      messagesToday: msgsToday.c,
      costToday: costToday.s,
    };
  },
};
