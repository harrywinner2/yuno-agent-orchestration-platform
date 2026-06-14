import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // in-memory DB + a dummy key so config/runtime init cleanly; runtime is
    // overridden with a deterministic fake in the workflow test.
    env: {
      DATABASE_PATH: ':memory:',
      OPENAI_API_KEY: 'test-dummy-key-not-a-secret',
      RUNTIME: 'directllm',
      TELEGRAM_BOT_TOKEN: '',
    },
    fileParallelism: false,
    include: ['test/**/*.test.ts'],
  },
});
