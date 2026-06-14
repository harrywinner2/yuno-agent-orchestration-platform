import type { ReactNode } from 'react';
import { useLive } from './live';
import { clock } from './ui';
import type { AppEvent } from './types';
import {
  IconArrowRight,
  IconArrowDown,
  IconArrowUp,
  IconBolt,
  IconCheck,
  IconClock,
  IconList,
  IconSearch,
} from './icons';

/** Maps an AppEvent to a feed line. Returns null for events we don't surface. */
function describe(
  ev: AppEvent,
  nameOf: (id: string | null | undefined) => string,
): { color: string; icon: ReactNode; body: ReactNode } | null {
  switch (ev.type) {
    case 'agent.status':
      return {
        color: 'var(--text-dim)',
        icon: <IconBolt size={15} />,
        body: (
          <>
            <b>{nameOf(ev.agentId)}</b> status <span className="mono">{ev.status}</span>
          </>
        ),
      };
    case 'run.started':
      return {
        color: 'var(--accent)',
        icon: <IconBolt size={15} />,
        body: (
          <>
            Run <span className="mono">{ev.runId.slice(0, 8)}</span> started ·{' '}
            <span className="faint">{ev.input.slice(0, 60)}</span>
          </>
        ),
      };
    case 'run.step':
      return {
        color: ev.step.verdict === 'rejected' ? 'var(--err)' : 'var(--role-coder)',
        icon: <IconList size={15} />,
        body: (
          <>
            <b>{ev.step.label || nameOf(ev.step.agent_id)}</b> step{' '}
            {ev.step.verdict && <span className="mono">{ev.step.verdict}</span>}
            {!ev.step.verdict && <span className="faint">{ev.step.status}</span>}
          </>
        ),
      };
    case 'run.transition':
      return {
        color: ev.when === 'rejected' ? 'var(--err)' : ev.when === 'approved' ? 'var(--ok)' : 'var(--text-faint)',
        icon: <IconArrowRight size={15} />,
        body: (
          <>
            transition <span className="mono">{ev.when}</span> · {ev.from} → {ev.to}
          </>
        ),
      };
    case 'run.finished':
      return {
        color: ev.status === 'done' ? 'var(--ok)' : 'var(--err)',
        icon: <IconCheck size={15} />,
        body: (
          <>
            Run <span className="mono">{ev.runId.slice(0, 8)}</span> {ev.status}
          </>
        ),
      };
    case 'message': {
      const m = ev.message;
      const dir =
        m.direction === 'inbound' ? <IconArrowUp size={15} /> : m.direction === 'outbound' ? <IconArrowDown size={15} /> : <IconArrowRight size={15} />;
      const color = m.direction === 'agent' ? 'var(--role-coder)' : 'var(--accent-2)';
      return {
        color,
        icon: dir,
        body: (
          <>
            <b>{m.direction === 'inbound' ? 'human' : nameOf(m.from_agent_id)}</b> → {m.direction === 'outbound' ? 'human' : nameOf(m.to_agent_id)}
            : <span className="faint">{m.body.slice(0, 60)}</span>
          </>
        ),
      };
    }
    case 'log':
      return {
        color: ev.log.level === 'warn' ? 'var(--warn)' : ev.log.level === 'error' ? 'var(--err)' : 'var(--text-faint)',
        icon: <IconSearch size={15} />,
        body: <span className="faint">{ev.log.message.slice(0, 80)}</span>,
      };
    case 'cost':
      return {
        color: 'var(--accent-2)',
        icon: <IconClock size={15} />,
        body: (
          <>
            cost tick +<span className="mono">${ev.deltaUsd.toFixed(4)}</span> · total{' '}
            <span className="mono">${ev.total.toFixed(2)}</span>
          </>
        ),
      };
    default:
      return null;
  }
}

export function LiveFeed({
  nameOf,
  max = 40,
}: {
  nameOf: (id: string | null | undefined) => string;
  max?: number;
}) {
  const live = useLive();
  const items = live.events.slice(0, max);

  if (items.length === 0) {
    return (
      <div className="empty" style={{ padding: 'var(--sp-6)' }}>
        <div className="faint">Waiting for live events… run a workflow or message an agent.</div>
      </div>
    );
  }

  return (
    <div className="feed">
      {items.map(({ at, ev }, i) => {
        const d = describe(ev, nameOf);
        if (!d) return null;
        return (
          <div className="feed-item" key={`${at}-${i}`}>
            <span className="ts">{clock(new Date(at).toISOString())}</span>
            <span className="ic" style={{ color: d.color }}>
              {d.icon}
            </span>
            <span className="body">{d.body}</span>
          </div>
        );
      })}
    </div>
  );
}
