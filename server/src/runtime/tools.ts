import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { config } from '../config.js';
import type { ToolKey } from '../types.js';

export interface ToolContext {
  runId?: string;
  agentId?: string;
  agentName?: string;
  /** agent->agent message send, injected by the engine. */
  sendMessage?: (to: string, body: string) => Promise<void> | void;
}

export interface ToolDef {
  key: ToolKey;
  description: string;
  parameters: Record<string, unknown>; // JSON schema for function-calling
  execute: (args: any, ctx: ToolContext) => Promise<string>;
}

function workspaceFor(ctx: ToolContext): string {
  const dir = path.join(config.workspaceDir, ctx.runId || 'adhoc');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function clip(s: string, n = 4000): string {
  return s.length > n ? s.slice(0, n) + `\n…[truncated ${s.length - n} chars]` : s;
}

// Safe arithmetic: only digits, operators, parens, decimal points, spaces.
function safeCalc(expr: string): string {
  if (!/^[\d\s+\-*/().,%^]+$/.test(expr)) return 'error: expression contains unsupported characters';
  const js = expr.replace(/\^/g, '**');
  try {
    // eslint-disable-next-line no-new-func
    const val = Function(`"use strict"; return (${js});`)();
    return String(val);
  } catch (e: any) {
    return `error: ${e?.message ?? 'cannot evaluate'}`;
  }
}

export const TOOLS: Record<ToolKey, ToolDef> = {
  calc: {
    key: 'calc',
    description: 'Evaluate a basic arithmetic expression. Use for any math.',
    parameters: {
      type: 'object',
      properties: { expression: { type: 'string', description: 'e.g. (1234 * 7) / 3' } },
      required: ['expression'],
    },
    execute: async ({ expression }) => safeCalc(String(expression ?? '')),
  },

  http_fetch: {
    key: 'http_fetch',
    description: 'Fetch the text content of an http(s) URL. Returns truncated body text.',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string' } },
      required: ['url'],
    },
    execute: async ({ url }) => {
      try {
        const u = new URL(String(url));
        if (!/^https?:$/.test(u.protocol)) return 'error: only http(s) URLs allowed';
        const res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(12000) });
        const text = await res.text();
        const stripped = text.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        return clip(`HTTP ${res.status} ${u.href}\n${stripped}`);
      } catch (e: any) {
        return `error: ${e?.message ?? 'fetch failed'}`;
      }
    },
  },

  web_search: {
    key: 'web_search',
    description: 'Search the web for a query. Returns a short list of result snippets.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
    execute: async ({ query }) => {
      try {
        const u = new URL('https://api.duckduckgo.com/');
        u.searchParams.set('q', String(query));
        u.searchParams.set('format', 'json');
        u.searchParams.set('no_html', '1');
        u.searchParams.set('skip_disambig', '1');
        const res = await fetch(u, { signal: AbortSignal.timeout(10000) });
        const data: any = await res.json();
        const out: string[] = [];
        if (data.AbstractText) out.push(`${data.Heading || 'Result'}: ${data.AbstractText} (${data.AbstractURL || ''})`);
        for (const t of data.RelatedTopics || []) {
          if (t.Text) out.push(`- ${t.Text}${t.FirstURL ? ` (${t.FirstURL})` : ''}`);
          if (out.length >= 6) break;
        }
        return out.length ? clip(out.join('\n')) : `No instant-answer results for "${query}". Try http_fetch on a specific URL.`;
      } catch (e: any) {
        return `error: web_search unavailable (${e?.message ?? 'network'}). Proceed without web results if needed.`;
      }
    },
  },

  file_write: {
    key: 'file_write',
    description: 'Write a text file into the run workspace (sandboxed). Use for code or artifacts.',
    parameters: {
      type: 'object',
      properties: {
        filename: { type: 'string', description: 'relative path, e.g. solution.py' },
        content: { type: 'string' },
      },
      required: ['filename', 'content'],
    },
    execute: async ({ filename, content }, ctx) => {
      try {
        const root = workspaceFor(ctx);
        const safe = path.normalize(String(filename)).replace(/^(\.\.(\/|\\|$))+/, '');
        const dest = path.join(root, safe);
        if (!dest.startsWith(root)) return 'error: path escapes workspace';
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, String(content ?? ''), 'utf8');
        return `wrote ${safe} (${Buffer.byteLength(String(content ?? ''))} bytes) to run workspace`;
      } catch (e: any) {
        return `error: ${e?.message ?? 'write failed'}`;
      }
    },
  },

  shell: {
    key: 'shell',
    description: 'Run a shell command inside the run workspace (sandboxed, 15s timeout). Allowlisted commands only.',
    parameters: {
      type: 'object',
      properties: { command: { type: 'string' } },
      required: ['command'],
    },
    execute: async ({ command }, ctx) => {
      const cmd = String(command ?? '').trim();
      const ALLOW = ['ls', 'cat', 'echo', 'node', 'python3', 'python', 'pytest', 'npm', 'pnpm', 'cat', 'head', 'tail', 'wc', 'grep', 'pwd', 'true'];
      const bin = cmd.split(/\s+/)[0];
      const BLOCK = /(rm\s|sudo|curl|wget|>|<|\|\||&&|;|\$\(|`|chmod|mv\s+\/|dd\s)/;
      if (!ALLOW.includes(bin)) return `error: '${bin}' is not in the shell allowlist (${ALLOW.join(', ')})`;
      if (BLOCK.test(cmd)) return 'error: command contains a blocked pattern (pipes/redirects/destructive ops)';
      const root = workspaceFor(ctx);
      return new Promise<string>((resolve) => {
        execFile('/bin/sh', ['-c', cmd], { cwd: root, timeout: 15000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
          if (err && (err as any).killed) return resolve('error: command timed out (15s)');
          const out = `${stdout || ''}${stderr ? `\n[stderr] ${stderr}` : ''}`.trim();
          resolve(clip(out || (err ? `error: ${err.message}` : '(no output)')));
        });
      });
    },
  },

  send_message: {
    key: 'send_message',
    description:
      'Send a message to another agent by name. Use to hand off work or feedback in a workflow.',
    parameters: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'recipient agent name' },
        body: { type: 'string' },
      },
      required: ['to', 'body'],
    },
    execute: async ({ to, body }, ctx) => {
      if (!ctx.sendMessage) return 'error: messaging not available in this context';
      await ctx.sendMessage(String(to), String(body));
      return `message delivered to ${to}`;
    },
  },
};

export function resolveTools(keys: ToolKey[], blocked: string[] = []): ToolDef[] {
  return keys
    .filter((k) => TOOLS[k] && !blocked.includes(k))
    .map((k) => TOOLS[k]);
}
