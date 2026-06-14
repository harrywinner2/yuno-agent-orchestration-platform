/**
 * SQLite schema. Applied idempotently at startup (CREATE TABLE IF NOT EXISTS).
 * One persistence layer for agent configs, memory, workflow state, runs,
 * execution history, messages, channels, and logs.
 */
export const SCHEMA = /* sql */ `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS agent (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'assistant',
  system_prompt TEXT NOT NULL DEFAULT '',
  model         TEXT NOT NULL DEFAULT 'gpt-4o-mini',
  status        TEXT NOT NULL DEFAULT 'idle',     -- idle|running|error|disabled
  tools         TEXT NOT NULL DEFAULT '[]',       -- json array of tool keys (allowlist)
  -- config blobs (kept inline for a small single-operator tool)
  memory        TEXT NOT NULL DEFAULT '[]',       -- json [{key,value,kind}]
  skills        TEXT NOT NULL DEFAULT '[]',       -- json [{name,description,steps[]}]
  schedules     TEXT NOT NULL DEFAULT '[]',       -- json [{id,kind,expr,task,enabled}]
  rules         TEXT NOT NULL DEFAULT '[]',       -- json [{action,mode}]  mode: auto|approval
  guardrails    TEXT NOT NULL DEFAULT '{}',       -- json {max_cost_usd,max_calls_per_run,blocked_actions[]}
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS channel (
  id             TEXT PRIMARY KEY,
  type           TEXT NOT NULL DEFAULT 'telegram',
  name           TEXT NOT NULL,
  bound_agent_id TEXT REFERENCES agent(id) ON DELETE SET NULL,
  status         TEXT NOT NULL DEFAULT 'disconnected', -- connected|disconnected
  config         TEXT NOT NULL DEFAULT '{}',           -- json (chat bindings etc.)
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workflow (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  graph       TEXT NOT NULL DEFAULT '{"nodes":[],"edges":[]}', -- json {nodes[],edges[]}
  status      TEXT NOT NULL DEFAULT 'idle',
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workflow_run (
  id            TEXT PRIMARY KEY,
  workflow_id   TEXT NOT NULL REFERENCES workflow(id) ON DELETE CASCADE,
  input         TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'running',  -- running|done|failed|needs_approval
  result        TEXT,
  est_cost_usd  REAL NOT NULL DEFAULT 0,
  tokens_in     INTEGER NOT NULL DEFAULT 0,
  tokens_out    INTEGER NOT NULL DEFAULT 0,
  started_at    TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at      TEXT
);

CREATE TABLE IF NOT EXISTS run_step (
  id          TEXT PRIMARY KEY,
  run_id      TEXT NOT NULL REFERENCES workflow_run(id) ON DELETE CASCADE,
  agent_id    TEXT,
  node_id     TEXT,
  seq         INTEGER NOT NULL DEFAULT 0,
  label       TEXT NOT NULL DEFAULT '',
  input       TEXT NOT NULL DEFAULT '',
  output      TEXT NOT NULL DEFAULT '',
  verdict     TEXT,                              -- approved|rejected|null (reviewer steps)
  status      TEXT NOT NULL DEFAULT 'running',   -- running|done|failed
  tool_calls  TEXT NOT NULL DEFAULT '[]',        -- json
  tokens_in   INTEGER NOT NULL DEFAULT 0,
  tokens_out  INTEGER NOT NULL DEFAULT 0,
  cost_usd    REAL NOT NULL DEFAULT 0,
  started_at  TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at    TEXT
);

CREATE TABLE IF NOT EXISTS message (
  id            TEXT PRIMARY KEY,
  run_id        TEXT REFERENCES workflow_run(id) ON DELETE CASCADE,
  from_agent_id TEXT,
  to_agent_id   TEXT,
  channel_id    TEXT,
  direction     TEXT NOT NULL DEFAULT 'agent',   -- agent|inbound|outbound
  body          TEXT NOT NULL DEFAULT '',
  meta          TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS log (
  id         TEXT PRIMARY KEY,
  run_id     TEXT,
  agent_id   TEXT,
  level      TEXT NOT NULL DEFAULT 'info',       -- debug|info|warn|error
  message    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_step_run   ON run_step(run_id, seq);
CREATE INDEX IF NOT EXISTS idx_msg_run    ON message(run_id, created_at);
CREATE INDEX IF NOT EXISTS idx_msg_chan   ON message(channel_id, created_at);
CREATE INDEX IF NOT EXISTS idx_log_run    ON log(run_id, created_at);
CREATE INDEX IF NOT EXISTS idx_run_wf     ON workflow_run(workflow_id, started_at);
`;
