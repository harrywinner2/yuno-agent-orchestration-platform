import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { SCHEMA } from './schema.js';

fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });

export const db = new Database(config.databasePath);
db.pragma('journal_mode = WAL');
db.exec(SCHEMA);

export function resetDb() {
  // Test helper: wipe all rows but keep the schema.
  const tables = ['log', 'message', 'run_step', 'workflow_run', 'workflow', 'channel', 'agent'];
  const tx = db.transaction(() => {
    for (const t of tables) db.exec(`DELETE FROM ${t};`);
  });
  tx();
}
