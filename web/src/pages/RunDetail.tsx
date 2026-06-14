import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAsync } from '../useAsync';
import { useLive } from '../live';
import { Avatar, Badge, ErrorState, Loading, money, fmtTokens, clock, roleClass } from '../ui';
import { IconArrowRight, IconArrowLeft } from '../icons';
import type { Agent, Log, Message, Step, ToolCall } from '../types';

function parseToolCalls(raw: string): ToolCall[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function StepCard({
  step,
  nameOf,
  roleName,
}: {
  step: Step;
  nameOf: (id: string | null) => string;
  roleName: (id: string | null) => string;
}) {
  const [open, setOpen] = useState(false);
  const calls = parseToolCalls(step.tool_calls);
  const stateClass = step.verdict === 'rejected' ? 'rejected' : step.status;
  const name = nameOf(step.agent_id);
  return (
    <div className={`tl-item ${stateClass}`}>
      <div className="tl-head">
        <Avatar name={name} role={roleName(step.agent_id)} />
        <b>{step.label || name}</b>
        {step.verdict && <Badge status={step.verdict}>{`VERDICT: ${step.verdict}`}</Badge>}
        {!step.verdict && <Badge status={step.status}>{step.status}</Badge>}
        <span className="mono">{clock(step.started_at)}</span>
      </div>
      <div className="tl-body">
        {step.output ? (
          <>
            <div style={{ whiteSpace: 'pre-wrap' }}>
              {open ? step.output : step.output.slice(0, 220) + (step.output.length > 220 ? '…' : '')}
            </div>
            {(step.output.length > 220 || step.input) && (
              <button className="collapse-btn" onClick={() => setOpen((o) => !o)}>
                {open ? 'Show less' : 'Show input + full output'}
              </button>
            )}
          </>
        ) : (
          <span className="faint">{step.status === 'running' ? 'running…' : 'no output'}</span>
        )}
        {open && step.input && (
          <div className="io">
            <b>input:</b>
            {'\n'}
            {step.input}
          </div>
        )}
        {calls.length > 0 && (
          <div className="io">
            {calls.map((c, i) => (
              <div key={i}>
                → {c.tool} {typeof c.args === 'string' ? c.args : JSON.stringify(c.args)}
                {c.result ? `  →  ${String(c.result).slice(0, 80)}` : ''}
              </div>
            ))}
          </div>
        )}
        <div className="stats">
          <span>tok {fmtTokens(step.tokens_in + step.tokens_out)}</span>
          <span>{money(step.cost_usd)}</span>
          <span>{calls.length} tool calls</span>
        </div>
      </div>
    </div>
  );
}

export default function RunDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const live = useLive();
  const run = useAsync(() => api.getRun(id), [id]);
  const agentsQ = useAsync(() => api.listAgents(), []);

  const agentById = useMemo(() => new Map((agentsQ.data ?? []).map((a: Agent) => [a.id, a])), [agentsQ.data]);
  const nameOf = (aid: string | null) => (aid ? agentById.get(aid)?.name ?? aid.slice(0, 8) : 'system');
  const roleOf = (aid: string | null) => (aid ? roleClass(agentById.get(aid)?.role) : '');

  const liveStatus = live.runStatus(id);
  const isRunning = (run.data?.status === 'running' || liveStatus === 'running') && liveStatus !== 'done' && liveStatus !== 'failed';

  // when a live run finishes, refetch the persisted detail
  useEffect(() => {
    if (liveStatus && liveStatus !== 'running') run.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveStatus]);

  if (run.loading) return <div className="content"><div className="wrap"><Loading rows={5} /></div></div>;
  if (run.error || !run.data)
    return (
      <div className="content">
        <div className="wrap">
          <ErrorState message={run.error ?? 'Run not found'} />
          <button className="btn" onClick={() => nav('/runs')}>← Back</button>
        </div>
      </div>
    );

  const d = run.data;

  // merge persisted steps with live steps (live wins on same seq)
  const liveSteps = live.runSteps(id);
  const stepMap = new Map<number, Step>();
  for (const s of d.steps) stepMap.set(s.seq, s);
  for (const s of liveSteps) stepMap.set(s.seq, s);
  const steps = [...stepMap.values()].sort((a, b) => a.seq - b.seq);

  // messages: persisted + live
  const msgMap = new Map<string, Message>();
  for (const m of d.messages) msgMap.set(m.id, m);
  for (const m of live.runMessages(id)) msgMap.set(m.id, m);
  const messages = [...msgMap.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));

  const logMap = new Map<string, Log>();
  for (const l of d.logs) logMap.set(l.id, l);
  for (const l of live.runLogs(id)) logMap.set(l.id, l);
  const logs = [...logMap.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));

  const tokensIn = steps.reduce((s, x) => s + x.tokens_in, 0) || d.tokens_in;
  const tokensOut = steps.reduce((s, x) => s + x.tokens_out, 0) || d.tokens_out;
  const cost = live.costTotal != null && isRunning ? live.costTotal : d.est_cost_usd;
  const rejects = steps.filter((s) => s.verdict === 'rejected').length;
  const status = (liveStatus as string) ?? d.status;

  return (
    <div className="content">
      <div className="wrap">
        <div className="page-head">
          <div>
            <h1>Run detail</h1>
            <p>
              <span className="mono">{d.id}</span> · started {clock(d.started_at)}
            </p>
          </div>
          <div className="spacer" />
          <Badge status={status} dot>
            {status}
          </Badge>
        </div>

        <div className="metric-row">
          <div className="metric">
            <div className="label">Steps</div>
            <div className="val">{steps.length}</div>
            <div className="delta flat">{steps.filter((s) => s.status === 'done').length} done</div>
          </div>
          <div className="metric">
            <div className="label">Tokens</div>
            <div className="val">{fmtTokens(tokensIn + tokensOut)}</div>
            <div className="delta flat">in {fmtTokens(tokensIn)} · out {fmtTokens(tokensOut)}</div>
          </div>
          <div className="metric accent-edge">
            <div className="label">Est. cost</div>
            <div className="val">{money(cost)}</div>
            <div className="delta flat">tokens × rate</div>
          </div>
          <div className="metric">
            <div className="label">Rejections</div>
            <div className="val">{rejects}</div>
            <div className="delta flat">{rejects > 0 ? 'feedback loop fired' : 'no rejects'}</div>
          </div>
        </div>

        <div className="grid" style={{ gridTemplateColumns: '1fr 420px' }}>
          <div className="card">
            <div className="card-head">
              <h3>Execution timeline</h3>
              <div className="spacer" />
              <span className="faint" style={{ fontSize: 'var(--fs-sm)' }}>
                ordered steps · tool I/O · cost
              </span>
            </div>
            <div className="card-pad">
              {steps.length === 0 ? (
                <div className="faint">{isRunning ? 'Waiting for first step…' : 'No steps recorded.'}</div>
              ) : (
                <div className="timeline">
                  {steps.map((s) => (
                    <StepCard key={s.id || s.seq} step={s} nameOf={nameOf} roleName={roleOf} />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="stack">
            <div className="card">
              <div className="card-head">
                <h3>Inter-agent messages</h3>
                <div className="spacer" />
                <a href="/messages" onClick={(e) => { e.preventDefault(); nav('/messages'); }} className="faint" style={{ fontSize: 'var(--fs-sm)' }}>
                  All →
                </a>
              </div>
              {messages.length === 0 ? (
                <div className="empty" style={{ padding: 'var(--sp-5)' }}>
                  <div className="faint">No messages yet.</div>
                </div>
              ) : (
                messages.map((m) => {
                  const reject = (() => {
                    try {
                      return JSON.parse(m.meta || '{}').rejected;
                    } catch {
                      return false;
                    }
                  })();
                  return (
                    <div className="msg" key={m.id}>
                      <div className="dir" style={{ color: reject ? 'var(--err)' : 'var(--role-coder)' }}>
                        {reject ? <IconArrowLeft size={16} /> : <IconArrowRight size={16} />}
                      </div>
                      <div className="mbody">
                        <div className="mhead">
                          <span className="from" style={roleOf(m.from_agent_id) ? { color: `var(--role-${roleOf(m.from_agent_id)})` } : undefined}>
                            {nameOf(m.from_agent_id)}
                          </span>
                          <span className="arrow">→</span>
                          <span className="to">{nameOf(m.to_agent_id)}</span>
                          <span className="ts">{clock(m.created_at)}</span>
                        </div>
                        <div className="mtext">{m.body}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="card card-pad">
              <div className="section-label">Final result</div>
              {d.result ? (
                <div className="transcript" style={{ maxHeight: 240 }}>
                  {d.result}
                </div>
              ) : (
                <div className="tl-body faint">
                  {isRunning ? 'Pending — run in progress.' : 'No final result recorded.'}
                </div>
              )}
            </div>

            {logs.length > 0 && (
              <div className="card">
                <div className="card-head">
                  <h3>Logs</h3>
                </div>
                <div className="card-pad">
                  <div className="transcript" style={{ maxHeight: 200 }}>
                    {logs.map((l) => (
                      <div key={l.id}>
                        <span className="faint">{clock(l.created_at)}</span>{' '}
                        <span style={{ color: l.level === 'warn' ? 'var(--warn)' : l.level === 'error' ? 'var(--err)' : 'var(--text-dim)' }}>
                          [{l.level}]
                        </span>{' '}
                        {l.message}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
