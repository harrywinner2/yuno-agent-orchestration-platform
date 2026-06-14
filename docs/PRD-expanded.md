# Yuno — AI Agent Orchestration Platform — Expanded PRD

## Original brief

Build a platform where users can create AI agents, configure how they behave and operate
(personality, tools, schedules, memory, limits), and connect them into collaborative
workflows. Agents must run on a real runtime, execute real tools, and communicate with each
other to complete tasks autonomously. At least one agent must be reachable through an external
messaging channel (WhatsApp, Telegram, or Slack) so a human can interact with it
conversationally. The platform must include a web UI for managing everything visually.

Deliverables: a working repository, a README explaining architecture decisions + how to run,
and a recorded demo of the end-to-end workflow including a live conversation with an agent
through the chosen messaging channel.

Evaluation weights: working end-to-end demo 40%, architecture & code quality 30%, UI/UX &
configurability 20%, documentation 10%.

Hard technical constraints: integrate one of OpenClaw / OpenCode / Goose as the execution
engine (justify the choice); candidate's choice of language/stack; must have a web UI, a
persistence layer (agent configs, memory, workflow state, execution history), and real-time
FE↔BE communication (WebSocket or SSE); must run fully local with a single setup command
(cloud optional); agents communicate asynchronously with persisted message history; the chosen
runtime must actually execute agent logic (not a mockup).

## Problem & users

**User:** a builder/operator who wants to stand up a small fleet of autonomous AI agents and
wire them into a pipeline without writing orchestration glue each time.

**Job:** "Let me define agents (who they are, what they can touch, when they wake up, what they
remember, what they're not allowed to do), connect them into a workflow with feedback loops,
and watch them collaborate to finish a real task — and let me (or a teammate) poke one of them
from Telegram."

**The single most important flow (the 40% demo):** Load the *Dev Pipeline* template
(Coder → Reviewer → Deployer with a reject→feedback loop). Run it on a concrete task. Watch
the agents call real tools, exchange messages, loop on rejection, and converge. Then open
Telegram, message the connected agent, and get a real, personality- and memory-aware reply
that shows up live in the monitoring view.

## Scope

**In scope**
- Agent CRUD with the full configuration surface: name, role, system prompt, model, tool
  access, channels, schedules, memory, skills, interaction rules (autonomous vs. approval),
  guardrails (cost/rate limits, blocked actions).
- Visual workflow builder (nodes = agents, edges = transitions with conditions/feedback loops),
  configurable — not hardcoded.
- ≥2 loadable workflow templates: **Dev Pipeline** and **Research Pipeline**.
- A real runtime (OpenCode behind an adapter) that executes agent turns, calls tools, and
  produces output. DirectLLM (OpenAI) fallback adapter for environments without the binary.
- Asynchronous inter-agent messaging with a persisted message bus and a visible conversation
  trail.
- Telegram channel: a human chats with the connected agent and gets a real response using that
  agent's prompt + memory + tools.
- Live monitoring: agent status, logs, inter-agent + channel messages, task/run progress, basic
  token/cost tracking, all pushed over WebSocket.
- Persistence (SQLite) for everything above.
- Single-command local run; best-effort Railway deploy.
- Tests for the critical paths; README with architecture diagram + runtime justification +
  extension guides.

**Out of scope (explicitly — do not build)**
- Multi-tenant auth / user accounts / RBAC (single-operator local tool; a single shared API key).
- Billing, payment, or real cloud-cost metering beyond token estimate × price.
- Fine-grained per-tool sandboxing beyond an allowlist + blocked-action guardrail.
- Mobile-native apps. The web UI is responsive but desktop-first.
- WhatsApp / Slack adapters (architecture leaves room — only Telegram is implemented; a guide
  explains how to add another).
- Vector DB / RAG. Memory is structured key/value + notes, not embeddings.

## Screens / routes (demo inventory)

This table is the contract: Phase 3 (mockup) and Phase 4 (build) implement exactly these.

| Route | Screen | Purpose | Key components | Data shown |
|---|---|---|---|---|
| `/` | **Dashboard / Live Monitoring** | At-a-glance system state, real-time | Metrics row (agents online, active runs, msgs today, est. cost), live activity feed, active-runs list, mini agent-status grid | Live counts, streaming events, run progress bars |
| `/agents` | **Agents list** | Browse/manage agents (CRUD entry) | Card/table grid of agents w/ status dot, role, model, channel badges; "New agent" button; row actions edit/delete/run | name, role, model, status, channels, last active |
| `/agents/:id` | **Agent detail / editor** | Create & configure one agent across all dimensions | Tabbed editor: Identity (name/role/system prompt/model), Tools, Channels, Schedules, Memory, Skills, Interaction rules, Guardrails; "Run once" + transcript panel | full agent config; recent runs; memory entries |
| `/workflows` | **Workflows list** | Browse workflows + load templates | Workflow cards (nodes/edges count, last run); "New workflow"; "Load template" (Dev Pipeline, Research Pipeline) | name, agent count, status, last run result |
| `/workflows/:id` | **Workflow builder** | Visually wire agents into a graph; run it | React Flow canvas (agent nodes, conditional edges, feedback-loop edges), node palette, edge condition editor, "Run workflow" w/ input, live run overlay | graph; per-node status during run; transitions firing |
| `/runs/:id` | **Run detail** | Inspect a single workflow execution | Timeline of steps, per-agent transcripts, inter-agent message trail, tool calls, tokens/cost, final result | ordered steps, messages, tool I/O, status, cost |
| `/channels` | **Channels** | Manage external messaging connections | Telegram connection status, which agent is bound, recent inbound/outbound messages, setup help | channel type, bound agent, connection state, recent msgs |
| `/messages` | **Message trail** | Unified, persisted conversation history | Filterable list (by run, by agent pair, by channel), threaded view | sender→recipient, body, type (agent/channel), timestamp |
| `/settings` | **Settings** | Runtime + provider config, key status | Runtime selector (OpenCode/DirectLLM), model defaults, provider key *status* (set/unset — never the value), cost-rate config | non-secret config; key presence booleans |

Global chrome: left sidebar nav (the 8 routes above, Agent detail reached from Agents),
top bar with live-connection indicator + global cost-today.

## Data model

SQLite. Minimal but complete for the demo.

- **agent** — `id, name, role, system_prompt, model, status (idle|running|error|disabled), created_at, updated_at`
- **agent_tool** — `agent_id, tool_key` (allowlist; tools: `web_search`, `http_fetch`, `file_write`, `shell`, `calc`, `send_message`)
- **agent_channel** — `agent_id, channel_id`
- **schedule** — `id, agent_id, kind (cron|interval), expr, task_prompt, enabled, last_run`
- **memory** — `id, agent_id, key, value, kind (fact|preference|note), created_at`
- **skill** — `id, agent_id, name, description, steps (json array of tool steps)`
- **interaction_rule** — `id, agent_id, action, mode (auto|approval)`
- **guardrail** — `agent_id, max_cost_usd, max_calls_per_run, blocked_actions (json)`
- **workflow** — `id, name, description, graph (json: nodes[], edges[] with condition), status, created_at`
- **workflow_run** — `id, workflow_id, input, status (running|done|failed|needs_approval), result, started_at, ended_at, est_cost_usd`
- **run_step** — `id, run_id, agent_id, node_id, seq, input, output, status, tokens_in, tokens_out, cost_usd, started_at, ended_at`
- **message** — `id, run_id (nullable), from_agent_id (nullable), to_agent_id (nullable), channel_id (nullable), direction (agent|inbound|outbound), body, meta (json), created_at`
- **channel** — `id, type (telegram), name, config (json: chat bindings), bound_agent_id, status (connected|disconnected), created_at`
- **log** — `id, run_id, agent_id, level, message, created_at`

Edge condition (workflow graph): `{ from, to, when: "approved"|"rejected"|"always", label }` —
this is what makes the Coder→Reviewer→(reject)→Coder / (approve)→Deployer loop configurable.

## AI surface (runtime) — what the deployed key powers

Every model call runs **server-side**; the browser never sees the key.

1. **Agent turn (core).** Input: agent system prompt + memory snapshot + skills + the task/message
   + available tools (allowlisted). Engine: OpenCode session (or DirectLLM fallback) with tool
   calling. Output: assistant text + structured tool calls + token usage. Rendered in run-step
   transcripts, run detail, and live feed. This is the "runtime actually executes agent logic"
   requirement.
2. **Reviewer verdict.** A reviewer-role agent turn whose output is parsed for an
   `approved|rejected` verdict + feedback; drives the conditional edge. Rendered as the transition
   decision on the workflow canvas + run timeline.
3. **Telegram reply.** Inbound human message → bound agent turn (same engine, with that agent's
   memory/tools) → reply sent back over Telegram and persisted. Rendered in `/channels` + `/messages`
   + live feed.
4. **Cost/token tracking.** Usage from each turn → estimated cost (tokens × configured rate),
   aggregated per run and per day. Rendered in dashboard + run detail.

Tools the runtime can actually execute (real, not stubbed): `web_search` (optional, via provider
or a simple search API; degrades to "no web" note if unconfigured), `http_fetch`, `calc`,
`file_write` (sandboxed to a run workspace dir), `shell` (sandboxed, allowlisted, off by default
behind guardrail), `send_message` (agent→agent on the bus). OpenCode brings real file/shell/code
tools natively for the Dev Pipeline.

## External integrations

- **OpenAI API** (default provider for both OpenCode and the DirectLLM fallback) — runtime key,
  untracked `.env` + Railway secret. Models default to `gpt-4o-mini` for cost; configurable.
- **OpenCode** (`opencode serve`) — the chosen execution engine; driven over its local HTTP API
  via an adapter. Optional at runtime: if the binary is absent, the platform automatically uses
  the DirectLLM adapter (documented), so the demo never hard-fails.
- **Telegram Bot API** — long-polling with a BotFather token (`.env` + Railway secret). No public
  webhook required.

## Acceptance criteria

A reviewer (and the live-verify step) can tick:
- [ ] Create an agent from the UI with name, role, system prompt, model, ≥1 tool, and it persists across restart.
- [ ] Configure an agent's memory, a schedule, a guardrail, and an interaction rule; all persist.
- [ ] Load the **Dev Pipeline** template; it appears as an editable graph (not hardcoded).
- [ ] Run a 2+ agent workflow on a real task: agents call tools, exchange messages, the reject→feedback loop fires at least once, and the run reaches a final conclusion.
- [ ] The full inter-agent message trail for that run is persisted and visible in the UI.
- [ ] Open Telegram, message the bound agent, get a real reply that reflects its prompt/memory; the exchange appears in live monitoring and `/messages`.
- [ ] Dashboard updates in real time over WebSocket during a run (status, logs, messages, progress, cost).
- [ ] `≥2` workflow templates are loadable and modifiable.
- [ ] Single command brings the whole stack up locally.
- [ ] Tests pass for agent creation, workflow execution, and message delivery.

## Open questions

None that block architecture. Runtime, channel, and delivery were resolved at intake (OpenCode /
Telegram / local-first + Railway). Live keys (OpenAI, Telegram) are needed only at runtime-verify
and demo time; the build proceeds against an untracked `.env` and degrades gracefully if absent.
