import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAsync } from '../useAsync';
import { useLive } from '../live';
import { LiveFeed } from '../LiveFeed';
import { Avatar, Badge, Loading, money } from '../ui';
import { IconAgents, IconClock, IconMessages, IconPlay, IconRefresh } from '../icons';
import type { Agent, Run } from '../types';

export default function Dashboard() {
  const nav = useNavigate();
  const live = useLive();
  const stats = useAsync(() => api.getStats(), []);
  const agents = useAsync(() => api.listAgents(), []);
  const runs = useAsync(() => api.listRuns(), []);

  const nameOf = useMemo(() => {
    const m = new Map((agents.data ?? []).map((a) => [a.id, a.name]));
    return (id: string | null | undefined) => (id ? m.get(id) ?? id.slice(0, 8) : '—');
  }, [agents.data]);

  // merge live agent statuses over the fetched list
  const agentList: Agent[] = (agents.data ?? []).map((a) => ({
    ...a,
    status: (live.agentStatus[a.id] as Agent['status']) ?? a.status,
  }));

  const liveRunning = new Set(
    live.events.filter((e) => e.ev.type === 'run.started').map((e) => (e.ev as { runId: string }).runId),
  );
  for (const e of live.events) if (e.ev.type === 'run.finished') liveRunning.delete((e.ev as { runId: string }).runId);

  const activeRuns: Run[] = (runs.data ?? []).filter(
    (r) => r.status === 'running' || liveRunning.has(r.id),
  );

  const onlineCount = agentList.filter((a) => a.status === 'running').length;
  const idleCount = agentList.filter((a) => a.status === 'idle').length;
  const errCount = agentList.filter((a) => a.status === 'error').length;
  const costToday = live.costTotal ?? stats.data?.costToday ?? 0;

  return (
    <div className="content">
      <div className="wrap-full">
        <div className="page-head">
          <div>
            <h1>Live Monitoring</h1>
            <p>Real-time system state · pushed over WebSocket</p>
          </div>
          <div className="spacer" />
          <button
            className="btn"
            onClick={() => {
              stats.reload();
              agents.reload();
              runs.reload();
            }}
          >
            <IconRefresh size={15} /> Refresh
          </button>
          <button className="btn primary" onClick={() => nav('/workflows')}>
            <IconPlay size={15} /> Run workflow
          </button>
        </div>

        <div className="metric-row">
          <div className="metric accent-edge">
            <div className="label">
              <IconAgents size={14} /> Agents online
            </div>
            <div className="val">
              {onlineCount}
              <span style={{ fontSize: 'var(--fs-md)', color: 'var(--text-faint)' }}> / {agentList.length}</span>
            </div>
            <div className="delta flat">
              {idleCount} idle · {errCount} error
            </div>
          </div>
          <div className="metric">
            <div className="label">
              <IconPlay size={14} /> Active runs
            </div>
            <div className="val">{activeRuns.length}</div>
            <div className="delta flat">{(runs.data ?? []).length} total runs</div>
          </div>
          <div className="metric">
            <div className="label">
              <IconMessages size={14} /> Messages today
            </div>
            <div className="val">{stats.data?.messagesToday ?? 0}</div>
            <div className="delta flat">agent ↔ agent + channel</div>
          </div>
          <div className="metric">
            <div className="label">
              <IconClock size={14} /> Est. cost today
            </div>
            <div className="val">{money(costToday)}</div>
            <div className="delta flat">{stats.data?.agentsRunning ?? 0} agents running</div>
          </div>
        </div>

        <div className="grid" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
          <div className="stack">
            <div className="card">
              <div className="card-head">
                <h3>Active runs</h3>
                <div className="spacer" />
                {activeRuns.length > 0 && (
                  <Badge status="running" dot>
                    {activeRuns.length} running
                  </Badge>
                )}
              </div>
              {runs.loading ? (
                <Loading rows={2} />
              ) : activeRuns.length === 0 ? (
                <div className="empty" style={{ padding: 'var(--sp-6)' }}>
                  <div className="faint">No active runs. Open a workflow and click Run.</div>
                </div>
              ) : (
                activeRuns.map((r) => {
                  const liveStatus = live.runStatus(r.id) ?? r.status;
                  const steps = live.runSteps(r.id);
                  return (
                    <div className="run-row" key={r.id}>
                      <div className="name">
                        <b>{r.input.slice(0, 28) || 'Run'}</b>
                        <div className="mono">{r.id.slice(0, 12)}</div>
                      </div>
                      <div className="prog">
                        <div className="meta">
                          <span>{steps.length ? `${steps.length} steps` : 'starting…'}</span>
                          <Badge status={liveStatus}>{liveStatus}</Badge>
                        </div>
                        <div className={`progress ${liveStatus === 'running' ? 'running' : ''}`}>
                          <i style={{ width: liveStatus === 'running' ? `${Math.min(90, steps.length * 25)}%` : '100%' }} />
                        </div>
                      </div>
                      <button className="btn sm" onClick={() => nav(`/runs/${r.id}`)}>
                        Open
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="card">
              <div className="card-head">
                <h3>Agent status</h3>
                <div className="spacer" />
                <a href="/agents" onClick={(e) => { e.preventDefault(); nav('/agents'); }} className="faint" style={{ fontSize: 'var(--fs-sm)' }}>
                  View all →
                </a>
              </div>
              <div className="card-pad">
                {agents.loading ? (
                  <Loading rows={2} />
                ) : (
                  <div className="status-grid">
                    {agentList.map((a) => (
                      <div className="status-cell" key={a.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/agents/${a.id}`)}>
                        <Avatar name={a.name} role={a.role} />
                        <div className="meta">
                          <b>{a.name}</b>
                          <span>
                            {a.role} · {a.model}
                          </span>
                        </div>
                        <Badge status={a.status} dot>
                          {a.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
            <div className="card-head">
              <h3>Live activity</h3>
              <div className="spacer" />
              <Badge status={live.connected ? 'accent' : 'idle'} dot={live.connected}>
                {live.connected ? 'streaming' : 'offline'}
              </Badge>
            </div>
            <div style={{ overflowY: 'auto', maxHeight: 620 }}>
              <LiveFeed nameOf={nameOf} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
