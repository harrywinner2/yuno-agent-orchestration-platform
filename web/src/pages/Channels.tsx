import { useMemo } from 'react';
import { api } from '../api';
import { useAsync } from '../useAsync';
import { useLive } from '../live';
import { Avatar, Badge, ErrorState, Loading, Empty, clock } from '../ui';
import { IconChannels } from '../icons';
import type { Agent, Channel } from '../types';

export default function Channels() {
  const live = useLive();
  const channelsQ = useAsync(() => api.listChannels(), []);
  const agentsQ = useAsync(() => api.listAgents(), []);
  const settings = useAsync(() => api.getSettings(), []);

  const agents = agentsQ.data ?? [];
  const nameOf = useMemo(() => {
    const m = new Map(agents.map((a: Agent) => [a.id, a.name]));
    return (id: string | null) => (id ? m.get(id) ?? id.slice(0, 8) : '—');
  }, [agents]);

  if (channelsQ.loading) return <div className="content"><div className="wrap"><Loading rows={3} /></div></div>;
  if (channelsQ.error) return <div className="content"><div className="wrap"><ErrorState message={channelsQ.error} /></div></div>;

  const channels = channelsQ.data ?? [];

  return (
    <div className="content">
      <div className="wrap">
        <div className="page-head">
          <div>
            <h1>Channels</h1>
            <p>External messaging connections — a human can talk to a bound agent</p>
          </div>
        </div>

        {channels.length === 0 ? (
          <div className="card">
            <Empty title="No channels configured" hint="Set TELEGRAM_BOT_TOKEN in .env and restart to enable Telegram." />
          </div>
        ) : (
          <div className="stack">
            {channels.map((c) => (
              <ChannelCard
                key={c.id}
                channel={c}
                liveStatus={live.channelStatus[c.id]}
                agents={agents}
                nameOf={nameOf}
                telegramKeySet={settings.data?.keys.telegram ?? false}
                onChange={() => channelsQ.reload()}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ChannelCard({
  channel,
  liveStatus,
  agents,
  nameOf,
  telegramKeySet,
  onChange,
}: {
  channel: Channel;
  liveStatus?: string;
  agents: Agent[];
  nameOf: (id: string | null) => string;
  telegramKeySet: boolean;
  onChange: () => void;
}) {
  const live = useLive();
  const status = liveStatus ?? channel.status;
  const messages = useAsync(() => api.listMessages({ channel_id: channel.id }), [channel.id]);

  // merge in live channel messages
  const liveMsgs = live.events
    .map((e) => e.ev)
    .filter((ev): ev is Extract<typeof ev, { type: 'message' }> => ev.type === 'message' && ev.message.channel_id === channel.id)
    .map((ev) => ev.message);
  const all = useMemo(() => {
    const map = new Map((messages.data ?? []).map((m) => [m.id, m]));
    for (const m of liveMsgs) map.set(m.id, m);
    return [...map.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.data, liveMsgs.length]);

  async function rebind(agentId: string) {
    await api.updateChannel(channel.id, { bound_agent_id: agentId === '' ? null : agentId });
    onChange();
  }

  const boundAgent = agents.find((a) => a.id === channel.bound_agent_id);

  return (
    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
      <div className="stack">
        <div className="card card-pad">
          <div className="gap-m" style={{ alignItems: 'flex-start' }}>
            <div className="avatar lg" style={{ background: 'rgba(79,140,255,.18)', color: 'var(--accent)' }}>
              <IconChannels size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="gap-s">
                <h3 style={{ fontSize: 'var(--fs-md)', fontWeight: 600, margin: 0, textTransform: 'capitalize' }}>{channel.type}</h3>
                <Badge status={status} dot>
                  {status}
                </Badge>
              </div>
              <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>
                {channel.name} · long-polling via BotFather token, no public webhook
              </p>
            </div>
          </div>
          <div className="divider" />
          <div className="field">
            <label>Bound agent</label>
            <select className="select" value={channel.bound_agent_id ?? ''} onChange={(e) => void rebind(e.target.value)}>
              <option value="">— none —</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.role}
                </option>
              ))}
            </select>
            {boundAgent && (
              <div className="list-row" style={{ marginTop: 'var(--sp-2)' }}>
                <Avatar name={boundAgent.name} role={boundAgent.role} />
                <div className="meta">
                  <b>{boundAgent.name}</b>
                  <span> · {boundAgent.role} · {boundAgent.model}</span>
                </div>
              </div>
            )}
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Bot token</label>
            <div className="gap-s">
              <Badge status={telegramKeySet ? 'ok' : 'idle'} dot>
                {telegramKeySet ? 'set' : 'not set'}
              </Badge>
              <span className="mono faint">env TELEGRAM_BOT_TOKEN · never shown</span>
            </div>
          </div>
        </div>

        <div className="card card-pad">
          <div className="section-label">Setup help</div>
          <ol className="muted" style={{ fontSize: 'var(--fs-sm)', paddingLeft: 18, lineHeight: 1.7 }}>
            <li>
              Create a bot with <span className="mono">@BotFather</span>, copy the token.
            </li>
            <li>
              Add <span className="mono">TELEGRAM_BOT_TOKEN</span> to <span className="mono">.env</span> and restart.
            </li>
            <li>Bind an agent here — its prompt + memory + tools power replies.</li>
            <li>Message the bot; the exchange streams to live monitoring &amp; the message trail.</li>
          </ol>
          <div className="divider" />
          <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>
            WhatsApp &amp; Slack are not built — the adapter layer leaves room; see the extension guide in the README.
          </div>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="card-head">
          {boundAgent && <Avatar name={boundAgent.name} role={boundAgent.role} />}
          <h3>{boundAgent ? `${boundAgent.name} · conversation` : 'Conversation'}</h3>
          <div className="spacer" />
          <Badge status={status === 'connected' ? 'accent' : 'idle'} dot={status === 'connected'}>
            {status === 'connected' ? 'live' : 'offline'}
          </Badge>
        </div>
        <div className="card-pad" style={{ flex: 1 }}>
          {messages.loading ? (
            <Loading rows={2} />
          ) : all.length === 0 ? (
            <div className="empty">
              <div className="faint">No messages yet. Message the bot on Telegram to see the exchange here.</div>
            </div>
          ) : (
            <div className="chat">
              {all.map((m) => (
                <div className={`bubble ${m.direction === 'inbound' ? 'in' : 'out'}`} key={m.id}>
                  {m.body}
                  <div className="b-meta">
                    {m.direction === 'inbound' ? 'human' : nameOf(m.from_agent_id)} · {clock(m.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
