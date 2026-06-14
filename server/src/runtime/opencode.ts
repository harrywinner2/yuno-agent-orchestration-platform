import { config } from '../config.js';
import type { RunResult } from '../types.js';
import type { AgentRuntime, RunInput } from './types.js';

/**
 * OpenCode runtime — the project's chosen execution engine (see README for the
 * tradeoff writeup). It drives a local `opencode serve` instance over its HTTP
 * API: create a session, send the agent's prompt + task as a message, collect
 * the assistant's text and the real tool calls OpenCode performed (file/shell/
 * code edits — exactly what the PRD's Coder→Reviewer→Deployer pipeline wants).
 *
 * OpenCode runs its own provider (point it at OpenAI) and its own native tools,
 * so we don't forward our JSON tools here — the engine executes agent logic for
 * real. Endpoint shapes can drift between opencode versions; every call is
 * defensive, and if the server isn't reachable the runtime factory transparently
 * falls back to DirectLLM so the platform never hard-fails.
 */
export class OpenCodeRuntime implements AgentRuntime {
  name = 'opencode';
  private base = config.opencodeBaseUrl.replace(/\/$/, '');

  async isAvailable(): Promise<boolean> {
    for (const probe of ['/config', '/app', '/']) {
      try {
        const res = await fetch(`${this.base}${probe}`, { signal: AbortSignal.timeout(1500) });
        if (res.ok) return true;
      } catch {
        /* try next */
      }
    }
    return false;
  }

  private async post(pathname: string, body: unknown): Promise<any> {
    const res = await fetch(`${this.base}${pathname}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    });
    if (!res.ok) throw new Error(`opencode ${pathname} -> ${res.status}`);
    return res.json();
  }

  async run(input: RunInput): Promise<RunResult> {
    const { agent, task } = input;

    // 1) create a session
    const session = await this.post('/session', {});
    const sessionId = session?.id ?? session?.sessionID ?? session?.data?.id;
    if (!sessionId) throw new Error('opencode: no session id returned');

    // 2) send the agent's instruction + task as one message
    const prompt =
      `You are ${agent.name} (${agent.role}).\n${agent.system_prompt}\n\n` +
      (agent.memory.length
        ? `Persistent memory:\n${agent.memory.map((m) => `- ${m.key}: ${m.value}`).join('\n')}\n\n`
        : '') +
      `Task:\n${task}`;

    const reply = await this.post(`/session/${sessionId}/message`, {
      model: agent.model || config.defaultModel,
      parts: [{ type: 'text', text: prompt }],
    });

    // 3) extract assistant text + tool calls from whatever shape we got back
    const text = extractText(reply);
    const toolCalls = extractToolCalls(reply);
    const usage = reply?.usage ?? reply?.info?.tokens ?? {};
    const tokensIn = usage.input ?? usage.prompt_tokens ?? 0;
    const tokensOut = usage.output ?? usage.completion_tokens ?? 0;

    return { text, toolCalls, tokensIn, tokensOut, engine: this.name };
  }
}

function extractText(reply: any): string {
  if (!reply) return '';
  if (typeof reply === 'string') return reply;
  if (typeof reply.text === 'string') return reply.text;
  const parts = reply.parts ?? reply.message?.parts ?? reply.data?.parts ?? [];
  const texts = (Array.isArray(parts) ? parts : [])
    .filter((p: any) => p?.type === 'text' && p.text)
    .map((p: any) => p.text);
  if (texts.length) return texts.join('\n');
  return reply.content ?? reply.output ?? '';
}

function extractToolCalls(reply: any): RunResult['toolCalls'] {
  const parts = reply?.parts ?? reply?.message?.parts ?? [];
  if (!Array.isArray(parts)) return [];
  return parts
    .filter((p: any) => p?.type === 'tool' || p?.type === 'tool-invocation')
    .map((p: any) => ({
      tool: p.tool ?? p.name ?? 'tool',
      args: p.args ?? p.input ?? {},
      result: typeof p.result === 'string' ? p.result : JSON.stringify(p.result ?? p.output ?? ''),
      ok: p.state !== 'error',
      ms: 0,
    }));
}
