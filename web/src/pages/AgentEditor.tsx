import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAsync } from '../useAsync';
import {
  Avatar,
  Badge,
  Banner,
  ErrorState,
  Loading,
  money,
  roleClass,
} from '../ui';
import { IconCheck, IconPlay, IconPlus, IconTrash } from '../icons';
import { TOOL_DESC, TOOL_KEYS } from '../types';
import type {
  Agent,
  AgentInput,
  InteractionRule,
  MemoryEntry,
  Schedule,
  Skill,
  ToolKey,
  TurnOutput,
} from '../types';

const MODELS = ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'];
const ROLES = ['Coder', 'Reviewer', 'Deployer', 'Researcher', 'Writer', 'Editor', 'Generalist'];
const TABS = ['identity', 'tools', 'channels', 'schedules', 'memory', 'skills', 'rules', 'guardrails'] as const;
type Tab = (typeof TABS)[number];

const emptyAgent: AgentInput = {
  name: '',
  role: 'Coder',
  system_prompt: '',
  model: 'gpt-4o-mini',
  tools: [],
  memory: [],
  skills: [],
  schedules: [],
  rules: [],
  guardrails: {},
};

export default function AgentEditor() {
  const { id = 'new' } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();

  const [form, setForm] = useState<AgentInput>(emptyAgent);
  const [loaded, setLoaded] = useState<Agent | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('identity');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  // run-once state
  const [task, setTask] = useState('');
  const [running, setRunning] = useState(false);
  const [turn, setTurn] = useState<TurnOutput | null>(null);
  const [runErr, setRunErr] = useState<string | null>(null);
  const [noKey, setNoKey] = useState(false);

  const channelsQ = useAsync(() => api.listChannels(), []);
  const boundChannel = useMemo(() => {
    const c = (channelsQ.data ?? []).find((x) => x.bound_agent_id === id);
    return c ? `${c.type} · ${c.name}` : null;
  }, [channelsQ.data, id]);

  useEffect(() => {
    if (isNew) return;
    setLoading(true);
    api
      .getAgent(id)
      .then((a) => {
        setLoaded(a);
        setForm({
          name: a.name,
          role: a.role,
          system_prompt: a.system_prompt,
          model: a.model,
          status: a.status,
          tools: a.tools,
          memory: a.memory,
          skills: a.skills,
          schedules: a.schedules,
          rules: a.rules,
          guardrails: a.guardrails,
        });
      })
      .catch((e) => setLoadErr(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [id, isNew]);

  const patch = (p: Partial<AgentInput>) => setForm((f) => ({ ...f, ...p }));

  async function save() {
    if (!form.name.trim()) {
      setSaveMsg('Name is required.');
      setTab('identity');
      return;
    }
    setSaving(true);
    setSaveMsg(null);
    try {
      if (isNew) {
        const created = await api.createAgent(form);
        nav(`/agents/${created.id}`, { replace: true });
      } else {
        const updated = await api.updateAgent(id, form);
        setLoaded(updated);
        setSaveMsg('Saved.');
        setTimeout(() => setSaveMsg(null), 2500);
      }
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  async function runOnce() {
    if (isNew) {
      setRunErr('Save the agent first, then run it.');
      return;
    }
    if (!task.trim()) {
      setRunErr('Enter a task to run.');
      return;
    }
    setRunning(true);
    setRunErr(null);
    setNoKey(false);
    setTurn(null);
    try {
      const out = await api.runAgent(id, task);
      setTurn(out);
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) setNoKey(true);
      else setRunErr(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  if (loading) return <div className="content"><div className="wrap"><Loading rows={5} /></div></div>;
  if (loadErr) return <div className="content"><div className="wrap"><ErrorState message={loadErr} /></div></div>;

  const status = loaded?.status ?? 'idle';

  return (
    <div className="content">
      <div className="wrap">
        <div className="page-head">
          <div className="gap-m">
            <Avatar name={form.name || '+'} role={form.role} lg />
            <div>
              <h1>{form.name || 'New agent'}</h1>
              <p>
                {form.role} {loaded && <>· <span className="mono">{loaded.id}</span></>}
              </p>
            </div>
          </div>
          <div className="spacer" />
          {!isNew && (
            <Badge status={status} dot>
              {status}
            </Badge>
          )}
          <button className="btn primary" onClick={() => void save()} disabled={saving}>
            <IconCheck size={15} /> {saving ? 'Saving…' : isNew ? 'Create agent' : 'Save'}
          </button>
        </div>

        {saveMsg && <Banner kind={saveMsg === 'Saved.' ? 'ok' : 'err'}>{saveMsg}</Banner>}

        <div className="grid" style={{ gridTemplateColumns: '1fr 360px' }}>
          <div>
            <div className="tabs">
              {TABS.map((t) => (
                <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
                  {t === 'rules' ? 'Interaction rules' : t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            {tab === 'identity' && (
              <div className="card card-pad">
                <div className="field-row">
                  <div className="field">
                    <label>Name</label>
                    <input className="input" value={form.name} onChange={(e) => patch({ name: e.target.value })} placeholder="Atlas" />
                  </div>
                  <div className="field">
                    <label>Role</label>
                    <select className="select" value={form.role} onChange={(e) => patch({ role: e.target.value })}>
                      {ROLES.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label>Model</label>
                  <select className="select" value={form.model} onChange={(e) => patch({ model: e.target.value })}>
                    {MODELS.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                  <div className="hint">Runs server-side via the runtime adapter. Key never reaches the browser.</div>
                </div>
                <div className="field">
                  <label>System prompt</label>
                  <textarea
                    className="textarea"
                    rows={8}
                    value={form.system_prompt}
                    onChange={(e) => patch({ system_prompt: e.target.value })}
                    placeholder="You are Atlas, a senior software engineer agent…"
                  />
                  <div className="hint">Combined at runtime with the agent's memory snapshot + allowed tools.</div>
                </div>
              </div>
            )}

            {tab === 'tools' && (
              <div className="card card-pad">
                <div className="section-label">Tool allowlist</div>
                {TOOL_KEYS.map((t) => {
                  const on = (form.tools ?? []).includes(t);
                  return (
                    <div className="list-row" key={t}>
                      <span className={`dot ${on ? 'ok' : 'idle'}`} />
                      <div className="meta">
                        <b>{t}</b>
                        <span className="mono"> · {TOOL_DESC[t]}</span>
                      </div>
                      <button
                        className={`toggle ${on ? 'on' : ''}`}
                        aria-label={`toggle ${t}`}
                        onClick={() =>
                          patch({
                            tools: on ? (form.tools ?? []).filter((x) => x !== t) : ([...(form.tools ?? []), t] as ToolKey[]),
                          })
                        }
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'channels' && (
              <div className="card card-pad">
                <div className="section-label">Bound channels</div>
                <div className="list-row">
                  <span className={`dot ${boundChannel ? 'connected' : 'idle'}`} />
                  <div className="meta">
                    <b>{boundChannel ?? 'No channel bound'}</b>
                    <span> {boundChannel ? '— reachable externally' : '— runs only inside workflows'}</span>
                  </div>
                </div>
                <div className="divider" />
                <button className="btn sm" onClick={() => nav('/channels')}>
                  Manage channels
                </button>
              </div>
            )}

            {tab === 'schedules' && (
              <SchedulesTab schedules={form.schedules ?? []} onChange={(s) => patch({ schedules: s })} />
            )}
            {tab === 'memory' && <MemoryTab memory={form.memory ?? []} onChange={(m) => patch({ memory: m })} />}
            {tab === 'skills' && <SkillsTab skills={form.skills ?? []} onChange={(s) => patch({ skills: s })} />}
            {tab === 'rules' && <RulesTab rules={form.rules ?? []} onChange={(r) => patch({ rules: r })} />}
            {tab === 'guardrails' && (
              <GuardrailsTab guardrails={form.guardrails ?? {}} onChange={(g) => patch({ guardrails: g })} />
            )}
          </div>

          {/* run-once side panel */}
          <div className="stack">
            <div className="card">
              <div className="card-head">
                <h3>Run once</h3>
                <div className="spacer" />
                <span className="faint" style={{ fontSize: 'var(--fs-sm)' }}>
                  ad-hoc turn
                </span>
              </div>
              <div className="card-pad">
                {noKey && (
                  <Banner kind="warn">
                    No <span className="mono">OPENAI_API_KEY</span> is set on the server. Add it to <span className="mono">.env</span>{' '}
                    to actually run agents — you can still browse and configure everything without it.
                  </Banner>
                )}
                {runErr && <ErrorState message={runErr} />}
                <div className="field" style={{ marginBottom: 'var(--sp-3)' }}>
                  <textarea
                    className="textarea"
                    rows={3}
                    placeholder="Task for this agent, e.g. 'Write a function that reverses a string'"
                    value={task}
                    onChange={(e) => setTask(e.target.value)}
                  />
                </div>
                <button className="btn primary" style={{ width: '100%' }} onClick={() => void runOnce()} disabled={running || isNew}>
                  <IconPlay size={15} /> {running ? 'Running…' : 'Run once'}
                </button>
                {isNew && <div className="hint" style={{ marginTop: 'var(--sp-2)' }}>Create the agent first to run it.</div>}

                {turn && (
                  <div style={{ marginTop: 'var(--sp-4)' }}>
                    <div className="gap-s" style={{ marginBottom: 'var(--sp-3)' }}>
                      {turn.verdict && (
                        <Badge status={turn.verdict}>{`VERDICT: ${turn.verdict}`}</Badge>
                      )}
                      <span className="badge tool">{turn.tokensIn + turn.tokensOut} tok</span>
                      <span className="badge tool">{money(turn.cost)}</span>
                      <span className="badge tool">{turn.toolCalls.length} tools</span>
                    </div>
                    <div className="transcript">{turn.text || '(no text output)'}</div>
                    {turn.toolCalls.length > 0 && (
                      <div style={{ marginTop: 'var(--sp-3)' }}>
                        <div className="section-label">Tool calls</div>
                        {turn.toolCalls.map((tc, i) => (
                          <div className="list-row" key={i}>
                            <span className={`dot ${tc.ok === false ? 'error' : 'ok'}`} />
                            <div className="meta">
                              <b>{tc.tool}</b>
                              <span className="mono"> · {typeof tc.args === 'string' ? tc.args : JSON.stringify(tc.args)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {loaded && (
              <div className="card card-pad">
                <div className="section-label">Summary</div>
                <div className="gap-s">
                  <Badge status={roleClass(loaded.role)}>{loaded.role}</Badge>
                  <span className="badge tool">{loaded.tools.length} tools</span>
                  <span className="badge tool">{loaded.memory.length} memory</span>
                  <span className="badge tool">{loaded.schedules.length} schedules</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- sub-tabs -------------------------------------------------------------

function SchedulesTab({ schedules, onChange }: { schedules: Schedule[]; onChange: (s: Schedule[]) => void }) {
  const add = () =>
    onChange([
      ...schedules,
      { id: `sch_${Math.random().toString(36).slice(2, 8)}`, kind: 'cron', expr: '0 3 * * *', task: '', enabled: true },
    ]);
  const upd = (i: number, p: Partial<Schedule>) => onChange(schedules.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const rm = (i: number) => onChange(schedules.filter((_, j) => j !== i));
  return (
    <div className="card card-pad">
      <div className="section-label">Schedules</div>
      {schedules.length === 0 && <div className="faint" style={{ marginBottom: 'var(--sp-3)' }}>No schedules. Add a cron or interval trigger.</div>}
      {schedules.map((s, i) => (
        <div className="list-row" key={s.id} style={{ flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
          <select className="select" style={{ width: 110 }} value={s.kind} onChange={(e) => upd(i, { kind: e.target.value as Schedule['kind'] })}>
            <option value="cron">cron</option>
            <option value="interval">interval</option>
          </select>
          <input className="input" style={{ width: 130 }} value={s.expr} onChange={(e) => upd(i, { expr: e.target.value })} placeholder={s.kind === 'cron' ? '0 3 * * *' : '3600'} />
          <input className="input" style={{ flex: 1, minWidth: 120 }} value={s.task} onChange={(e) => upd(i, { task: e.target.value })} placeholder="task prompt" />
          <button className={`toggle ${s.enabled ? 'on' : ''}`} aria-label="enabled" onClick={() => upd(i, { enabled: !s.enabled })} />
          <button className="btn ghost icon sm danger" onClick={() => rm(i)}>
            <IconTrash size={14} />
          </button>
        </div>
      ))}
      <button className="btn sm" style={{ marginTop: 'var(--sp-2)' }} onClick={add}>
        <IconPlus size={14} /> Add schedule
      </button>
    </div>
  );
}

function MemoryTab({ memory, onChange }: { memory: MemoryEntry[]; onChange: (m: MemoryEntry[]) => void }) {
  const add = () => onChange([...memory, { key: '', value: '', kind: 'fact' }]);
  const upd = (i: number, p: Partial<MemoryEntry>) => onChange(memory.map((m, j) => (j === i ? { ...m, ...p } : m)));
  const rm = (i: number) => onChange(memory.filter((_, j) => j !== i));
  return (
    <div className="card">
      <div className="card-head">
        <h3>Memory entries</h3>
        <div className="spacer" />
        <span className="faint" style={{ fontSize: 'var(--fs-sm)' }}>
          structured K/V + notes (no embeddings)
        </span>
      </div>
      <div className="kv-row faint" style={{ textTransform: 'uppercase', fontSize: 'var(--fs-xs)' }}>
        <span>Key</span>
        <span>Value</span>
        <span>Kind</span>
        <span />
      </div>
      {memory.map((m, i) => (
        <div className="kv-row" key={i}>
          <input className="input" value={m.key} onChange={(e) => upd(i, { key: e.target.value })} placeholder="repo" />
          <input className="input" value={m.value} onChange={(e) => upd(i, { value: e.target.value })} placeholder="value" />
          <select className="select" value={m.kind} onChange={(e) => upd(i, { kind: e.target.value as MemoryEntry['kind'] })}>
            <option value="fact">fact</option>
            <option value="preference">preference</option>
            <option value="note">note</option>
          </select>
          <button className="btn ghost icon sm danger right" onClick={() => rm(i)}>
            <IconTrash size={14} />
          </button>
        </div>
      ))}
      <div style={{ padding: 'var(--sp-4)' }}>
        <button className="btn sm" onClick={add}>
          <IconPlus size={14} /> Add entry
        </button>
      </div>
    </div>
  );
}

function SkillsTab({ skills, onChange }: { skills: Skill[]; onChange: (s: Skill[]) => void }) {
  const add = () => onChange([...skills, { name: '', description: '', steps: [] }]);
  const upd = (i: number, p: Partial<Skill>) => onChange(skills.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const rm = (i: number) => onChange(skills.filter((_, j) => j !== i));
  return (
    <div className="card card-pad">
      <div className="section-label">Skills (ordered tool steps)</div>
      {skills.length === 0 && <div className="faint" style={{ marginBottom: 'var(--sp-3)' }}>No skills defined.</div>}
      {skills.map((s, i) => (
        <div className="card card-pad" key={i} style={{ marginBottom: 'var(--sp-3)', background: 'var(--surface-2)' }}>
          <div className="field-row">
            <div className="field" style={{ marginBottom: 'var(--sp-3)' }}>
              <label>Name</label>
              <input className="input" value={s.name} onChange={(e) => upd(i, { name: e.target.value })} placeholder="apply-and-test" />
            </div>
            <div className="field" style={{ marginBottom: 'var(--sp-3)' }}>
              <label>Description</label>
              <input className="input" value={s.description} onChange={(e) => upd(i, { description: e.target.value })} placeholder="write patch then test" />
            </div>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Steps (comma-separated)</label>
            <input
              className="input mono"
              value={s.steps.join(', ')}
              onChange={(e) => upd(i, { steps: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })}
              placeholder="file_write, shell(pytest), send_message"
            />
          </div>
          <button className="btn ghost sm danger" style={{ marginTop: 'var(--sp-3)' }} onClick={() => rm(i)}>
            <IconTrash size={14} /> Remove
          </button>
        </div>
      ))}
      <button className="btn sm" onClick={add}>
        <IconPlus size={14} /> New skill
      </button>
    </div>
  );
}

function RulesTab({ rules, onChange }: { rules: InteractionRule[]; onChange: (r: InteractionRule[]) => void }) {
  const add = () => onChange([...rules, { action: '', mode: 'auto' }]);
  const upd = (i: number, p: Partial<InteractionRule>) => onChange(rules.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const rm = (i: number) => onChange(rules.filter((_, j) => j !== i));
  return (
    <div className="card card-pad">
      <div className="section-label">Interaction rules — autonomous vs. approval</div>
      {rules.length === 0 && <div className="faint" style={{ marginBottom: 'var(--sp-3)' }}>No rules. Default behaviour is autonomous.</div>}
      {rules.map((r, i) => (
        <div className="list-row" key={i}>
          <input className="input" style={{ flex: 1 }} value={r.action} onChange={(e) => upd(i, { action: e.target.value })} placeholder="shell · git push" />
          <select className="select" style={{ width: 130 }} value={r.mode} onChange={(e) => upd(i, { mode: e.target.value as InteractionRule['mode'] })}>
            <option value="auto">auto</option>
            <option value="approval">approval</option>
          </select>
          <button className="btn ghost icon sm danger" onClick={() => rm(i)}>
            <IconTrash size={14} />
          </button>
        </div>
      ))}
      <div className="hint" style={{ marginTop: 'var(--sp-2)' }}>
        Approval-gated actions pause the run with status <b>needs_approval</b> until an operator confirms.
      </div>
      <button className="btn sm" style={{ marginTop: 'var(--sp-3)' }} onClick={add}>
        <IconPlus size={14} /> Add rule
      </button>
    </div>
  );
}

function GuardrailsTab({
  guardrails,
  onChange,
}: {
  guardrails: { max_cost_usd?: number; max_calls_per_run?: number; blocked_actions?: string[] };
  onChange: (g: { max_cost_usd?: number; max_calls_per_run?: number; blocked_actions?: string[] }) => void;
}) {
  const [newBlock, setNewBlock] = useState('');
  const blocked = guardrails.blocked_actions ?? [];
  return (
    <div className="card card-pad">
      <div className="field-row">
        <div className="field">
          <label>Max cost / run (USD)</label>
          <input
            className="input mono"
            type="number"
            step="0.01"
            value={guardrails.max_cost_usd ?? ''}
            onChange={(e) => onChange({ ...guardrails, max_cost_usd: e.target.value === '' ? undefined : Number(e.target.value) })}
            placeholder="0.50"
          />
        </div>
        <div className="field">
          <label>Max tool calls / run</label>
          <input
            className="input mono"
            type="number"
            value={guardrails.max_calls_per_run ?? ''}
            onChange={(e) => onChange({ ...guardrails, max_calls_per_run: e.target.value === '' ? undefined : Number(e.target.value) })}
            placeholder="40"
          />
        </div>
      </div>
      <div className="field" style={{ marginBottom: 0 }}>
        <label>Blocked actions</label>
        <div className="gap-s">
          {blocked.map((b, i) => (
            <span className="badge error" key={i} style={{ cursor: 'pointer' }} onClick={() => onChange({ ...guardrails, blocked_actions: blocked.filter((_, j) => j !== i) })}>
              {b} ✕
            </span>
          ))}
        </div>
        <div className="gap-s" style={{ marginTop: 'var(--sp-3)' }}>
          <input className="input" style={{ flex: 1 }} value={newBlock} onChange={(e) => setNewBlock(e.target.value)} placeholder="shell · rm -rf" />
          <button
            className="btn sm"
            onClick={() => {
              if (!newBlock.trim()) return;
              onChange({ ...guardrails, blocked_actions: [...blocked, newBlock.trim()] });
              setNewBlock('');
            }}
          >
            <IconPlus size={14} /> add
          </button>
        </div>
      </div>
    </div>
  );
}
