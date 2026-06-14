import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { config, hasAiKey } from './config.js';
import './db/index.js'; // ensure schema is applied
import api from './api/routes.js';
import { attachWebSocket } from './ws/hub.js';
import { reloadSchedules } from './engine/scheduler.js';
import { startTelegram, telegramEnabled } from './channels/telegram.js';
import { seedIfEmpty } from './templates/index.js';
import { runtimeStatus } from './runtime/index.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }));
app.use('/api', api);

// Serve the built frontend if present (production / single-container deploy).
const webDist = path.join(config.repoRoot, 'web', 'dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

const server = http.createServer(app);
attachWebSocket(server);

async function main() {
  seedIfEmpty();
  reloadSchedules();
  await startTelegram();

  const rt = await runtimeStatus();
  server.listen(config.port, () => {
    console.log(`\n  Yuno Orchestrator — http://localhost:${config.port}`);
    console.log(`  runtime: configured=${rt.configured} active=${rt.active} (opencode ${rt.opencodeAvailable ? 'up' : 'down'})`);
    console.log(`  ai key:  ${hasAiKey() ? 'set' : 'MISSING — set OPENAI_API_KEY in .env to run agents'}`);
    console.log(`  telegram:${telegramEnabled() ? ' enabled' : ' disabled (set TELEGRAM_BOT_TOKEN to enable)'}`);
    if (!fs.existsSync(webDist)) console.log(`  (frontend served separately by Vite in dev)\n`);
  });
}

main().catch((e) => {
  console.error('fatal startup error:', e);
  process.exit(1);
});
