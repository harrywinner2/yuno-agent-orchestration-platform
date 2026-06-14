import { EventEmitter } from 'node:events';

/**
 * One in-process event bus. The engine, scheduler, and channels emit here;
 * the WebSocket hub is the only subscriber that forwards to browsers. Keeping a
 * single bus means "what the UI sees live" and "what gets persisted" come from
 * the same place.
 */
export type AppEvent =
  | { type: 'agent.status'; agentId: string; status: string }
  | { type: 'run.started'; runId: string; workflowId: string; input: string }
  | { type: 'run.step'; runId: string; step: any }
  | { type: 'run.transition'; runId: string; from: string; to: string; when: string }
  | { type: 'run.finished'; runId: string; status: string; result?: string; cost?: number }
  | { type: 'message'; message: any }
  | { type: 'log'; log: any }
  | { type: 'cost'; deltaUsd: number; total: number }
  | { type: 'channel.status'; channelId: string; status: string };

class Bus extends EventEmitter {
  emitEvent(e: AppEvent) {
    this.emit('event', e);
  }
  onEvent(fn: (e: AppEvent) => void) {
    this.on('event', fn);
    return () => this.off('event', fn);
  }
}

export const bus = new Bus();
bus.setMaxListeners(100);
