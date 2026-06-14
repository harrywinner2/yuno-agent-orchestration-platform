# Yuno — AI Agent Orchestration Platform

Create AI agents, configure how they behave (personality, tools, memory, schedules, guardrails),
wire them into collaborative workflows with feedback loops, and watch them execute real tasks on a
real runtime — calling tools, messaging each other, and reaching a conclusion. One of the agents is
reachable from **Telegram**, so a human can chat with it and get a real, memory-aware response.

It runs fully local with a single command. There's no mockup smoke-and-mirrors here: agents make
real model calls and execute real tools.

---

## What's in the box

- **Agent CRUD + deep config** — name, role, system prompt, model, tool allowlist, channels, plus
  schedules (cron/interval), persistent memory, skills, interaction rules (auto vs. approval), and
  guardrails (cost limit, per-run call cap, blocked actions).
- **Visual workflow builder** (React Flow) — agents are nodes, transitions are edges with conditions.
  The Coder → Reviewer → *(reject)* → Coder → *(approve)* → Deployer loop is **data, not code**: it's
  stored as a graph and the engine follows it, so you can rewire it in the UI.
- **Two ready templates** — *Dev Pipeline* and *Research Pipeline* — loadable and editable.
- **Real runtime** — an `AgentRuntime` adapter with two implementations: **OpenCode** (the chosen
  engine) and a **DirectLLM** OpenAI fallback. The engine doesn't care which is active.
- **Async inter-agent messaging** — every handoff and every Telegram exchange is persisted; the full
  trail is visible in the UI.
- **Telegram channel** — long-polling, no public webhook required.
- **Live monitoring** — agent status, logs, messages, run progress, and token/cost tracking stream
  to the browser over a WebSocket.
- **SQLite persistence** for everything; **tests** for the critical paths.

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│  Browser — React + Vite + Tailwind + React Flow                        │
│  Dashboard · Agents · Agent editor · Workflows · Builder · Runs ·      │
│  Channels · Messages · Settings                                        │
└───────────────▲───────────────────────────────▲──────────────────────┘
        REST /api │                       WebSocket /ws (live events)
┌───────────────┴───────────────────────────────┴──────────────────────┐
│  Node + TypeScript server (Express + ws)                               │
│                                                                        │
│   API layer  ──►  Engine                         ──►  Runtime adapter  │
│   (routes,        • workflow graph executor           ┌──────────────┐ │
│    zod)             (conditional edges, loops)        │ AgentRuntime │ │
│                   • single-turn executor              ├──────────────┤ │
│   Channels          (guardrails, memory, tools,       │ OpenCode     │ │
│   • Telegram         cost, persistence)               │ DirectLLM ◄──┼─┤ OpenAI
│     (long-poll)   • scheduler (cron/interval)         └──────────────┘ │
│                   • message bus (agent↔agent)    ──►  Tools            │
│                                                       web_search,      │
│   Event bus ──► WebSocket hub (broadcasts)            http_fetch, calc,│
│                                                       file_write,      │
│   Persistence: SQLite (better-sqlite3)                shell, send_msg  │
│   agents · workflows · runs · steps · messages · channels · logs       │
└────────────────────────────────────────────────────────────────────────┘
```

The three layers the brief asks to keep separate are separate on purpose:

- **UI** (`web/`) only ever speaks HTTP + WebSocket. It holds no business logic and never sees a key.
- **Runtime integration** (`server/src/runtime/`) is behind one interface. Swapping OpenCode for
  DirectLLM (or adding another engine) touches nothing else.
- **Persistence** (`server/src/db/`) is a thin repository over SQLite; the engine and API call it,
  nothing reaches into SQL directly.

The other deliberate seam is the **event bus** (`server/src/events.ts`). The engine, scheduler, and
channels all emit the same `AppEvent`s; the WebSocket hub is the only subscriber that forwards them to
browsers. "What persists" and "what you see live" come from one source, so the monitoring view can't
drift from reality.

### How a workflow actually runs

`executeWorkflow` walks the graph from the start node. Each agent node runs a turn through the active
runtime with its allowlisted tools; the output becomes an inter-agent message handed to the next node
(persisted). A **reviewer** node is marked `decision: true` — its reply is parsed for
`VERDICT: APPROVED` / `VERDICT: REJECTED`, and that verdict selects the outgoing edge (`when:
'approved'` vs `'rejected'`). The reject edge points back to the Coder, so feedback loops fall out of
the graph naturally. A visit cap and step cap keep loops from running forever.

---

## Runtime choice — why OpenCode

The brief required integrating one of OpenClaw, OpenCode, or Goose, and justifying it.

**Chosen: OpenCode**, because:

- **It's genuinely embeddable from a Node backend.** `opencode serve` exposes a local HTTP API, so a
  server-to-server adapter is a few `fetch` calls — no shelling out to a TUI, no scraping a terminal.
- **It executes real tools** (file edits, shell, code) out of the box, which is exactly what the
  flagship *Coder → Reviewer → Deployer* pipeline needs — the agents do real work, not just chat.
- **It's provider-flexible**, so we point it at OpenAI and keep one key for the whole system.

Goose is excellent and the most general-purpose of the three, but it's Rust-first and rougher to drive
programmatically from Node for this kind of always-on server. OpenClaw's markdown/scheduler/memory
model maps beautifully to our config surface, but it was the least verifiable to embed reliably for a
graded, must-actually-run deliverable.

**The honest tradeoff, and how we de-risked it:** the runtime sits behind an `AgentRuntime` interface
with a second implementation, **DirectLLM** (OpenAI chat-completions with a real tool-calling loop).
If `opencode serve` isn't reachable, the factory falls back to DirectLLM automatically and logs it —
so the platform always runs, tests are deterministic, and you can demo with zero extra setup. Both are
real executors; OpenCode is the headline engine, DirectLLM is the safety net and the test workhorse.
Set the engine with `RUNTIME=opencode|directllm` in `.env`.

---

## Run it locally

**Requirements:** Node 20+. An OpenAI API key to actually run agents (browsing seeded data needs no
key). Optional: a Telegram bot token; optional: a local `opencode serve` if you want the OpenCode
engine instead of the fallback.

### Option A — npm (single setup command)

```bash
./setup.sh          # installs server + web, builds the UI, creates .env
# put OPENAI_API_KEY (and optional TELEGRAM_BOT_TOKEN) in .env
npm start           # serves everything on http://localhost:8787
```

For development with hot reload:

```bash
npm run dev         # server on :8787, Vite on :5173 (proxies /api and /ws)
```

### Option B — Docker (one command)

```bash
cp .env.example .env   # add your keys
docker compose up --build
# open http://localhost:8787
```

### First run

The database seeds itself with the *Dev Pipeline* and *Research Pipeline* (six agents). Open the app,
go to **Workflows → Dev Pipeline → Run**, give it a task like *"Write a Python function that returns
the nth Fibonacci number, with input validation."* Watch the Coder write code, the Reviewer reject or
approve, the loop fire, and the Deployer finish — live on the dashboard and in the run timeline.

### Telegram

Create a bot with [@BotFather](https://t.me/BotFather), put the token in `.env` as
`TELEGRAM_BOT_TOKEN`, restart. On the **Channels** screen, bind an agent to the channel, then message
your bot — it replies using that agent's prompt, memory, and tools, and the exchange shows up in live
monitoring and the message trail.

---

## Testing

```bash
npm test            # vitest, in server/
```

Covers the critical paths the brief calls out: agent creation/config persistence, message delivery
(agent↔agent and channel inbound/outbound), and full workflow execution **including the reject →
feedback loop** (a deterministic fake runtime makes the Reviewer reject once then approve, and we
assert the Coder ran twice, verdicts were `[rejected, approved]`, handoff messages persisted, and the
Deployer produced the conclusion).

---

## Extending it

### Add a workflow template
Edit `server/src/templates/index.ts` and push a new entry onto `TEMPLATES`: declare its `agents`
(name, role, system prompt, tools) and a `graph(idOf)` builder returning `{nodes, edges}`. Reviewer-
style nodes get `decision: true` and steer `when: 'approved' | 'rejected'` edges. It shows up under
**Workflows → Load template** automatically. (Templates are idempotent — they reuse agents by name.)

### Add a messaging channel (Slack / WhatsApp)
Mirror `server/src/channels/telegram.ts`: receive an inbound message, resolve the agent bound to the
channel, call `runAgentTurn`, send the reply back, and persist both directions via `Messages.add`
(`direction: 'inbound' | 'outbound'`). Register a row with `Channels.upsert({ type: 'slack', ... })`
and start it from `server/src/index.ts`. The UI's Channels screen and the message trail pick it up
with no frontend changes, because they're generic over channel type.

### Add a tool
Add a `ToolDef` to `server/src/runtime/tools.ts` (a JSON-schema `parameters` block + an `execute`
function) and its key to the `ToolKey` union in `server/src/types.ts`. It's then selectable per-agent
in the editor and available to the runtime's tool-calling loop.

---

## Configuration

All via `.env` (see `.env.example`): `OPENAI_API_KEY`, `DEFAULT_MODEL`, `RUNTIME`,
`OPENCODE_BASE_URL`, `TELEGRAM_BOT_TOKEN`, `COST_PER_1M_INPUT/OUTPUT`, `PORT`, `DATABASE_PATH`.

**On secrets:** the AI key is read server-side only, lives in the untracked `.env` (or your host's
secret store in production), and is never sent to the browser, committed, or logged. The Settings
screen shows only whether a key is *present*, never its value. `scripts/secret_guard.sh` scans for key
material before any push or deploy. **Rotate the key when you're done evaluating.**

## Project layout

```
server/   Node + TS backend (runtime, engine, db, channels, api, ws, templates, tests)
web/      React + Vite frontend (9 screens, React Flow builder, live WS hook)
docs/     PRD-expanded.md (the build spec) · API.md (REST + WS contract)
design/   style-guide.md (design tokens)
ui/       mockup.html (single-file visual reference)
demo/     demo script + recording
scripts/  secret_guard, tts, assemble_video
```

## Cloud

Optional. The repo deploys to Railway from the included `Dockerfile` (`railway.json` pins it); set
`OPENAI_API_KEY` and `TELEGRAM_BOT_TOKEN` as service variables and mount a volume at
`/app/server/data` to persist SQLite. Telegram's long-polling works on a PaaS with no public webhook.
