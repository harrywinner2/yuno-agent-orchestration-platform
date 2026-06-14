import { useMemo, useState } from 'react';
import { api } from '../api';
import { useAsync } from '../useAsync';
import { useLive } from '../live';
import { Empty, ErrorState, Loading, clock, roleClass } from '../ui';
import { IconArrowRight, IconArrowDown, IconArrowUp } from '../icons';
import type { Agent, Message } from '../types';

type Filter = 'all' | 'agent' | 'channel';

export default function Messages() {
  const live = useLive();
  const messagesQ = useAsync(() => api.listMessages(), []);
  const agentsQ = useAsync(() => api.listAgents(), []);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');

  const agents = agentsQ.data ?? [];
  const agentById = useMemo(() => new Map(agents.map((a: Agent) => [a.id, a])), [agents]);
  const nameOf = (id: string | null) => (id ? agentById.get(id)?.name ?? id.slice(0, 8) : '—');
  const roleOf = (id: string | null) => (id ? roleClass(agentById.get(id)?.role) : '');

  // merge persisted + live messages
  const liveMsgs = live.events
    .map((e) => e.ev)
    .filter((ev): ev is Extract<typeof ev, { type: 'message' }> => ev.type === 'message')
    .map((ev) => ev.message);

  const all = useMemo(() => {
    const map = new Map((messagesQ.data ?? []).map((m) => [m.id, m]));
    for (const m of liveMsgs) map.set(m.id, m);
    return [...map.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messagesQ.data, liveMsgs.length]);

  const filtered = all.filter((m) => {
    if (filter === 'agent' && m.direction !== 'agent') return false;
    if (filter === 'channel' && m.direction === 'agent') return false;
    if (search && !m.body.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if (messagesQ.loading) return <div className="content"><div className="wrap"><Loading rows={4} /></div></div>;
  if (messagesQ.error) return <div className="content"><div className="wrap"><ErrorState message={messagesQ.error} /></div></div>;

  return (
    <div className="content">
      <div className="wrap">
        <div className="page-head">
          <div>
            <h1>Message trail</h1>
            <p>Unified, persisted conversation history — agent ↔ agent and channel</p>
          </div>
          <div className="spacer" />
          <span className="badge tool">{all.length} messages</span>
        </div>

        <div className="filters">
          {(['all', 'agent', 'channel'] as Filter[]).map((f) => (
            <span key={f} className={`chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'agent' ? 'Agent ↔ Agent' : 'Channel'}
            </span>
          ))}
          <div style={{ flex: 1 }} />
          <input
            className="input"
            placeholder="Search messages…"
            style={{ maxWidth: 220, fontSize: 'var(--fs-sm)' }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="card">
          {filtered.length === 0 ? (
            <Empty title="No messages" hint="Run a workflow or message a channel-bound agent." />
          ) : (
            filtered.map((m) => <MessageRow key={m.id} m={m} nameOf={nameOf} roleOf={roleOf} />)
          )}
        </div>
      </div>
    </div>
  );
}

function MessageRow({
  m,
  nameOf,
  roleOf,
}: {
  m: Message;
  nameOf: (id: string | null) => string;
  roleOf: (id: string | null) => string;
}) {
  const isChannel = m.direction !== 'agent';
  const from = m.direction === 'inbound' ? 'human' : nameOf(m.from_agent_id);
  const to = m.direction === 'outbound' ? 'human' : nameOf(m.to_agent_id);
  const dirIcon =
    m.direction === 'inbound' ? <IconArrowUp size={16} /> : m.direction === 'outbound' ? <IconArrowDown size={16} /> : <IconArrowRight size={16} />;
  const dirColor = m.direction === 'inbound' ? 'var(--ok)' : m.direction === 'outbound' ? 'var(--accent)' : 'var(--role-coder)';
  const fromRole = roleOf(m.from_agent_id);
  return (
    <div className="msg">
      <div className="dir" style={{ color: dirColor }}>
        {dirIcon}
      </div>
      <div className="mbody">
        <div className="mhead">
          <span className="from" style={fromRole ? { color: `var(--role-${fromRole})` } : undefined}>
            {from}
          </span>
          <span className="arrow">→</span>
          <span className="to">{to}</span>
          {isChannel ? (
            <span className="badge tool">telegram · {m.direction}</span>
          ) : m.run_id ? (
            <span className="badge accent mono">{m.run_id.slice(0, 8)}</span>
          ) : null}
          <span className="ts">{clock(m.created_at)}</span>
        </div>
        <div className="mtext">{m.body}</div>
      </div>
    </div>
  );
}
