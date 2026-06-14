import cron, { type ScheduledTask } from 'node-cron';
import { Agents, Logs, Messages } from '../db/repo.js';
import { runAgentTurn } from './executor.js';

/**
 * Wakes agents on their configured schedules (cron expression or fixed
 * interval). A fired schedule runs an ad-hoc agent turn with the schedule's task
 * prompt; the result is persisted as a message + log so it shows up in live
 * monitoring. Re-load whenever an agent's schedules change.
 */
const jobs: { stop: () => void }[] = [];

export function reloadSchedules() {
  for (const j of jobs) {
    try {
      j.stop();
    } catch {
      /* noop */
    }
  }
  jobs.length = 0;

  for (const agent of Agents.list()) {
    for (const s of agent.schedules ?? []) {
      if (!s.enabled) continue;
      const fire = async () => {
        try {
          Logs.add('info', `Schedule fired for ${agent.name}: ${s.task.slice(0, 80)}`, { agent_id: agent.id });
          const fresh = Agents.get(agent.id);
          if (!fresh) return;
          const turn = await runAgentTurn({ agent: fresh, task: s.task, label: `scheduled: ${agent.name}` });
          Messages.add({
            from_agent_id: agent.id,
            to_agent_id: null,
            direction: 'agent',
            body: turn.text,
            meta: { scheduled: true, scheduleId: s.id },
          });
        } catch (e: any) {
          Logs.add('error', `Scheduled run for ${agent.name} failed: ${e?.message ?? e}`, { agent_id: agent.id });
        }
      };

      if (s.kind === 'cron') {
        if (!cron.validate(s.expr)) {
          Logs.add('warn', `Invalid cron "${s.expr}" for ${agent.name}`, { agent_id: agent.id });
          continue;
        }
        const task: ScheduledTask = cron.schedule(s.expr, fire);
        jobs.push({ stop: () => task.stop() });
      } else {
        const seconds = Math.max(5, Number(s.expr) || 0);
        const handle = setInterval(fire, seconds * 1000);
        jobs.push({ stop: () => clearInterval(handle) });
      }
    }
  }
  Logs.add('info', `Scheduler loaded ${jobs.length} active schedule(s).`);
}
