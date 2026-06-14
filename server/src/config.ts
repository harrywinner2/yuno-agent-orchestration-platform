import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// repo root is two levels up from server/src
const repoRoot = path.resolve(__dirname, '..', '..');

function num(v: string | undefined, fallback: number): number {
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

export const config = {
  repoRoot,
  port: num(process.env.PORT, 8787),
  nodeEnv: process.env.NODE_ENV ?? 'development',

  openaiKey: process.env.OPENAI_API_KEY?.trim() || '',
  defaultModel: process.env.DEFAULT_MODEL?.trim() || 'gpt-4o-mini',
  reviewerModel: process.env.REVIEWER_MODEL?.trim() || 'gpt-4o-mini',

  costPer1mInput: num(process.env.COST_PER_1M_INPUT, 0.15),
  costPer1mOutput: num(process.env.COST_PER_1M_OUTPUT, 0.6),

  runtime: (process.env.RUNTIME?.trim() || 'opencode') as 'opencode' | 'directllm',
  opencodeBaseUrl: process.env.OPENCODE_BASE_URL?.trim() || 'http://127.0.0.1:4096',

  telegramToken: process.env.TELEGRAM_BOT_TOKEN?.trim() || '',

  databasePath:
    process.env.DATABASE_PATH?.trim() ||
    path.join(repoRoot, 'server', 'data', 'yuno.sqlite'),

  // Workspace where the file_write / shell tools operate (sandbox).
  workspaceDir: path.join(repoRoot, 'run-workspaces'),
};

/** True only when we actually have a key to call a model. */
export const hasAiKey = () => config.openaiKey.length > 10;

export function costOf(tokensIn: number, tokensOut: number): number {
  return (
    (tokensIn / 1_000_000) * config.costPer1mInput +
    (tokensOut / 1_000_000) * config.costPer1mOutput
  );
}
