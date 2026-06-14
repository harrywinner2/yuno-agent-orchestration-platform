import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { bus } from '../events.js';

/**
 * WebSocket hub: the single real-time channel between backend and browser. Every
 * AppEvent on the in-process bus (run steps, messages, logs, status, cost) is
 * broadcast to all connected clients. The frontend uses this for live monitoring.
 */
export function attachWebSocket(server: Server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'hello', at: new Date().toISOString() }));
    ws.on('error', () => {});
  });

  const unsub = bus.onEvent((e) => {
    const payload = JSON.stringify(e);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(payload);
    }
  });

  // keepalive
  const ping = setInterval(() => {
    for (const c of wss.clients) if (c.readyState === WebSocket.OPEN) c.ping();
  }, 30000);

  wss.on('close', () => {
    clearInterval(ping);
    unsub();
  });

  return wss;
}
