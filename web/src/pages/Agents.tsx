import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAsync } from '../useAsync';
import { useLive } from '../live';
import { Avatar, Badge, ErrorState, Loading, Empty, roleClass, timeAgo } from '../ui';
import { IconGrid, IconList, IconPlus } from '../icons';
import type { Agent } from '../types';

export default function Agents() {
  const nav = useNavigate();
  const live = useLive();
  const { data, loading, error, reload } = useAsync(() => api.listAgents(), []);
  const [view, setView] = useState<'grid' | 'table'>('grid');

  const channels = useAsync(() => api.listChannels(), []);
  const boundByAgent = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of channels.data ?? []) if (c.bound_agent_id) m.set(c.bound_agent_id, c.type);
    return m;
  }, [channels.data]);

  const agents: Agent[] = (data ?? []).map((a) => ({
    ...a,
    status: (live.agentStatus[a.id] as Agent['status']) ?? a.status,
  }));

  const onlineCount = agents.filter((a) => a.status === 'running').length;

  async function del(id: string, name: string) {
    if (!confirm(`Delete agent "${name}"? This cannot be undone.`)) return;
    await api.deleteAgent(id);
    reload();
  }

  return (
    <div className="content">
      <div className="wrap-full">
        <div className="page-head">
          <div>
            <h1>Agents</h1>
            <p>
              {agents.length} agents · {onlineCount} online · configure identity, tools, channels and guardrails
            </p>
          </div>
          <div className="spacer" />
          <div className="gap-s">
            <button className={`btn sm ${view === 'grid' ? '' : 'ghost'}`} onClick={() => setView('grid')}>
              <IconGrid size={15} /> Grid
            </button>
            <button className={`btn sm ${view === 'table' ? '' : 'ghost'}`} onClick={() => setView('table')}>
              <IconList size={15} /> Table
            </button>
          </div>
          <button className="btn primary" onClick={() => nav('/agents/new')}>
            <IconPlus size={15} /> New agent
          </button>
        </div>

        {error && <ErrorState message={error} />}
        {loading ? (
          <Loading rows={4} />
        ) : agents.length === 0 ? (
          <div className="card">
            <Empty title="No agents yet" hint="Create one, or load a workflow template to seed a fleet." />
          </div>
        ) : view === 'grid' ? (
          <div className="grid grid-3">
            {agents.map((a) => (
              <div className={`agent-card ${roleClass(a.role)}`} key={a.id} onClick={() => nav(`/agents/${a.id}`)}>
                <div className="top">
                  <Avatar name={a.name} role={a.role} />
                  <div className="meta">
                    <h3>{a.name}</h3>
                    <div className="role">
                      {a.role} · <span className="mono">{a.model}</span>
                    </div>
                  </div>
                  <Badge status={a.status} dot>
                    {a.status}
                  </Badge>
                </div>
                <div className="desc">{a.system_prompt || 'No system prompt set.'}</div>
                <div className="foot">
                  {a.tools.slice(0, 4).map((t) => (
                    <span className="badge tool" key={t}>
                      {t}
                    </span>
                  ))}
                  {boundByAgent.has(a.id) && <span className="badge accent">{boundByAgent.get(a.id)}</span>}
                  <span style={{ marginLeft: 'auto' }} className="mono">
                    {timeAgo(a.updated_at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="card">
            <table>
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Role</th>
                  <th>Model</th>
                  <th>Status</th>
                  <th>Channels</th>
                  <th>Updated</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr className="clickable" key={a.id} onClick={() => nav(`/agents/${a.id}`)}>
                    <td>
                      <div className="agent-cell">
                        <Avatar name={a.name} role={a.role} />
                        <div className="meta">
                          <b>{a.name}</b>
                          <span className="mono">{a.id}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge status={roleClass(a.role)}>{a.role}</Badge>
                    </td>
                    <td className="mono muted">{a.model}</td>
                    <td>
                      <Badge status={a.status} dot>
                        {a.status}
                      </Badge>
                    </td>
                    <td>{boundByAgent.has(a.id) ? <span className="badge accent">{boundByAgent.get(a.id)}</span> : <span className="faint">—</span>}</td>
                    <td className="faint">{timeAgo(a.updated_at)}</td>
                    <td className="right nowrap">
                      <button
                        className="btn ghost sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          nav(`/agents/${a.id}`);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="btn ghost sm danger"
                        onClick={(e) => {
                          e.stopPropagation();
                          void del(a.id, a.name);
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
