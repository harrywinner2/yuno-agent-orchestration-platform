import { useEffect, useRef, useState, useCallback } from 'react';
import type { AppEvent, Log, Message, Step } from './types';

export interface LiveState {
  connected: boolean;
  /** newest-first ring buffer of recent events with a local timestamp */
  events: { at: number; ev: AppEvent }[];
  /** latest known status per agent id */
  agentStatus: Record<string, string>;
  /** latest known status per channel id */
  channelStatus: Record<string, string>;
  /** running total cost reported by the server (cost events) */
  costTotal: number | null;
}

const MAX_EVENTS = 200;

function wsUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws`;
}

/**
 * Single shared WebSocket connection to /ws. Parses the AppEvent union and keeps
 * a recent-event buffer plus derived live state. Components subscribe via the
 * returned snapshot; helper selectors derive per-run feeds from `events`.
 */
export function useLiveEvents(): LiveState & {
  runSteps: (runId: string) => Step[];
  runMessages: (runId: string) => Message[];
  runLogs: (runId: string) => Log[];
  runStatus: (runId: string) => string | null;
  runTransitions: (runId: string) => { from: string; to: string; when: string }[];
} {
  const [state, setState] = useState<LiveState>({
    connected: false,
    events: [],
    agentStatus: {},
    channelStatus: {},
    costTotal: null,
  });
  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let closed = false;

    const connect = () => {
      if (closed) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl());
      } catch {
        retryRef.current = setTimeout(connect, 2000);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => setState((s) => ({ ...s, connected: true }));
      ws.onclose = () => {
        setState((s) => ({ ...s, connected: false }));
        if (!closed) retryRef.current = setTimeout(connect, 2000);
      };
      ws.onerror = () => ws.close();
      ws.onmessage = (msg) => {
        let ev: AppEvent;
        try {
          ev = JSON.parse(msg.data);
        } catch {
          return;
        }
        setState((s) => {
          const next: LiveState = {
            ...s,
            events: [{ at: Date.now(), ev }, ...s.events].slice(0, MAX_EVENTS),
          };
          if (ev.type === 'agent.status') {
            next.agentStatus = { ...s.agentStatus, [ev.agentId]: ev.status };
          } else if (ev.type === 'channel.status') {
            next.channelStatus = { ...s.channelStatus, [ev.channelId]: ev.status };
          } else if (ev.type === 'cost') {
            next.costTotal = ev.total;
          }
          return next;
        });
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryRef.current) clearTimeout(retryRef.current);
      wsRef.current?.close();
    };
  }, []);

  // Events are newest-first; reverse to chronological for per-run feeds.
  const chrono = useCallback(() => [...state.events].reverse(), [state.events]);

  const runSteps = useCallback(
    (runId: string): Step[] => {
      const out: Record<number, Step> = {};
      for (const { ev } of chrono()) {
        if (ev.type === 'run.step' && ev.runId === runId) out[ev.step.seq] = ev.step;
      }
      return Object.values(out).sort((a, b) => a.seq - b.seq);
    },
    [chrono],
  );

  const runMessages = useCallback(
    (runId: string): Message[] =>
      chrono()
        .filter((e) => e.ev.type === 'message' && e.ev.message.run_id === runId)
        .map((e) => (e.ev as Extract<AppEvent, { type: 'message' }>).message),
    [chrono],
  );

  const runLogs = useCallback(
    (runId: string): Log[] =>
      chrono()
        .filter((e) => e.ev.type === 'log' && e.ev.log.run_id === runId)
        .map((e) => (e.ev as Extract<AppEvent, { type: 'log' }>).log),
    [chrono],
  );

  const runStatus = useCallback(
    (runId: string): string | null => {
      let status: string | null = null;
      for (const { ev } of chrono()) {
        if (ev.type === 'run.started' && ev.runId === runId) status = 'running';
        if (ev.type === 'run.finished' && ev.runId === runId) status = ev.status;
      }
      return status;
    },
    [chrono],
  );

  const runTransitions = useCallback(
    (runId: string) =>
      chrono()
        .filter((e) => e.ev.type === 'run.transition' && e.ev.runId === runId)
        .map((e) => {
          const t = e.ev as Extract<AppEvent, { type: 'run.transition' }>;
          return { from: t.from, to: t.to, when: t.when };
        }),
    [chrono],
  );

  return { ...state, runSteps, runMessages, runLogs, runStatus, runTransitions };
}
