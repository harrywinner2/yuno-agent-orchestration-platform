import OpenAI from 'openai';
import { config, hasAiKey } from '../config.js';
import type { RunResult } from '../types.js';
import type { AgentRuntime, RunInput } from './types.js';

/**
 * DirectLLM runtime — drives OpenAI chat-completions with a real tool-calling
 * loop. This is the workhorse used by tests and as the automatic fallback when
 * the OpenCode binary/server isn't reachable. The same AgentRuntime interface
 * means the engine doesn't care which one is active.
 */
export class DirectLLMRuntime implements AgentRuntime {
  name = 'directllm';
  private client: OpenAI | null = null;

  private getClient(): OpenAI {
    if (!this.client) this.client = new OpenAI({ apiKey: config.openaiKey });
    return this.client;
  }

  async isAvailable(): Promise<boolean> {
    return hasAiKey();
  }

  async run(input: RunInput): Promise<RunResult> {
    const { agent, task, tools, toolContext } = input;
    const maxCalls = input.maxToolCalls ?? 6;

    const memoryBlock = agent.memory.length
      ? `\n\nKnown facts & preferences (your persistent memory):\n${agent.memory
          .map((m) => `- (${m.kind}) ${m.key}: ${m.value}`)
          .join('\n')}`
      : '';
    const skillBlock = agent.skills.length
      ? `\n\nSkills you can follow (named procedures):\n${agent.skills
          .map((s) => `- ${s.name}: ${s.description} [steps: ${s.steps.join(' → ')}]`)
          .join('\n')}`
      : '';

    const system =
      `You are ${agent.name}, role: ${agent.role}.\n${agent.system_prompt}` +
      memoryBlock +
      skillBlock +
      (tools.length
        ? `\n\nYou have tools available — use them when they help. Always finish with a clear, self-contained answer.`
        : '');

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: system },
      ...(input.history ?? []).map((h) => ({ role: h.role, content: h.content } as any)),
      { role: 'user', content: task },
    ];

    const toolSpecs: OpenAI.Chat.ChatCompletionTool[] = tools.map((t) => ({
      type: 'function',
      function: { name: t.key, description: t.description, parameters: t.parameters as any },
    }));

    const client = this.getClient();
    let tokensIn = 0;
    let tokensOut = 0;
    const toolCalls: RunResult['toolCalls'] = [];

    for (let iter = 0; iter <= maxCalls; iter++) {
      const completion = await client.chat.completions.create({
        model: agent.model || config.defaultModel,
        messages,
        tools: toolSpecs.length ? toolSpecs : undefined,
        temperature: 0.4,
      });
      tokensIn += completion.usage?.prompt_tokens ?? 0;
      tokensOut += completion.usage?.completion_tokens ?? 0;

      const choice = completion.choices[0];
      const msg = choice.message;
      messages.push(msg as any);

      const calls = msg.tool_calls ?? [];
      if (!calls.length || iter === maxCalls) {
        const text = msg.content?.toString() ?? '';
        if (calls.length && iter === maxCalls) {
          // hit the cap — return whatever text we have plus a note
          return { text: text || '(reached tool-call limit)', toolCalls, tokensIn, tokensOut, engine: this.name };
        }
        return { text, toolCalls, tokensIn, tokensOut, engine: this.name };
      }

      for (const call of calls) {
        const tool = tools.find((t) => t.key === call.function.name);
        let args: any = {};
        try {
          args = JSON.parse(call.function.arguments || '{}');
        } catch {
          /* leave args empty */
        }
        const started = Date.now();
        let result = `error: unknown tool ${call.function.name}`;
        let ok = false;
        if (tool) {
          try {
            result = await tool.execute(args, toolContext);
            ok = !result.startsWith('error:');
          } catch (e: any) {
            result = `error: ${e?.message ?? 'tool threw'}`;
          }
        }
        const rec = { tool: call.function.name, args, result, ok, ms: Date.now() - started };
        toolCalls.push(rec);
        input.onEvent?.({ kind: 'tool', data: rec });
        messages.push({ role: 'tool', tool_call_id: call.id, content: result } as any);
      }
    }

    return { text: '(no response)', toolCalls, tokensIn, tokensOut, engine: this.name };
  }
}
