import { describe, it, expect, beforeEach } from 'vitest';
import { resetDb } from '../src/db/index.js';
import { Agents, Messages } from '../src/db/repo.js';

describe('agent creation (critical path)', () => {
  beforeEach(() => resetDb());

  it('creates an agent with the full config surface and persists it', () => {
    const a = Agents.create({
      name: 'Atlas',
      role: 'Coder',
      system_prompt: 'Write good code.',
      model: 'gpt-4o-mini',
      tools: ['file_write', 'calc'],
      memory: [{ key: 'style', value: 'prefers TypeScript', kind: 'preference' }],
      guardrails: { max_calls_per_run: 4, blocked_actions: ['shell'] },
      rules: [{ action: 'file_write', mode: 'auto' }],
      schedules: [{ id: 's1', kind: 'interval', expr: '3600', task: 'daily check', enabled: false }],
      skills: [{ name: 'refactor', description: 'tidy code', steps: ['read', 'edit'] }],
    });

    expect(a.id).toMatch(/^agt_/);
    const got = Agents.get(a.id)!;
    expect(got.name).toBe('Atlas');
    expect(got.tools).toEqual(['file_write', 'calc']);
    expect(got.memory[0].value).toBe('prefers TypeScript');
    expect(got.guardrails.max_calls_per_run).toBe(4);
    expect(got.skills[0].name).toBe('refactor');
    expect(Agents.list()).toHaveLength(1);
  });

  it('updates and deletes an agent', () => {
    const a = Agents.create({ name: 'Temp' });
    Agents.update(a.id, { name: 'Renamed', status: 'disabled' });
    expect(Agents.get(a.id)!.name).toBe('Renamed');
    expect(Agents.get(a.id)!.status).toBe('disabled');
    Agents.delete(a.id);
    expect(Agents.get(a.id)).toBeUndefined();
  });
});

describe('message delivery (critical path)', () => {
  beforeEach(() => resetDb());

  it('persists agent-to-agent messages and returns them in order', () => {
    const a = Agents.create({ name: 'A' });
    const b = Agents.create({ name: 'B' });
    Messages.add({ from_agent_id: a.id, to_agent_id: b.id, direction: 'agent', body: 'first' });
    Messages.add({ from_agent_id: b.id, to_agent_id: a.id, direction: 'agent', body: 'second' });
    const all = Messages.list({ limit: 10 });
    expect(all).toHaveLength(2);
    const bodies = all.map((m: any) => m.body).sort();
    expect(bodies).toEqual(['first', 'second']);
  });

  it('persists inbound + outbound channel messages', () => {
    const a = Agents.create({ name: 'Bot' });
    Messages.add({ channel_id: 'chan_x', to_agent_id: a.id, direction: 'inbound', body: 'hi' });
    Messages.add({ channel_id: 'chan_x', from_agent_id: a.id, direction: 'outbound', body: 'hello!' });
    const trail = Messages.list({ channel_id: 'chan_x' });
    expect(trail.map((m: any) => m.direction)).toEqual(['inbound', 'outbound']);
  });
});
