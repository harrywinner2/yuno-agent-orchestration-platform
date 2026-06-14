# Yuno Orchestrator — Backend API contract

Base: `/api` (dev: Vite proxies `/api` and `/ws` → `http://localhost:8787`). All JSON.

## Agents
- `GET    /api/agents` → `Agent[]`
- `GET    /api/agents/:id` → `Agent`
- `POST   /api/agents` (body: AgentInput) → `Agent` (201)
- `PATCH  /api/agents/:id` (partial AgentInput) → `Agent`
- `DELETE /api/agents/:id` → `{ok:true}`
- `POST   /api/agents/:id/run` (body `{task:string}`) → `TurnOutput` (runs one ad-hoc turn; 400 if no AI key)

**Agent**: `{ id, name, role, system_prompt, model, status: 'idle'|'running'|'error'|'disabled',
tools: ToolKey[], memory: {key,value,kind:'fact'|'preference'|'note'}[],
skills: {name,description,steps:string[]}[],
schedules: {id,kind:'cron'|'interval',expr,task,enabled}[],
rules: {action,mode:'auto'|'approval'}[],
guardrails: {max_cost_usd?,max_calls_per_run?,blocked_actions?:string[]},
created_at, updated_at }`

**ToolKey** = `'web_search'|'http_fetch'|'calc'|'file_write'|'shell'|'send_message'`
**TurnOutput** = `{ text, verdict:'approved'|'rejected'|null, tokensIn, tokensOut, cost, toolCalls[] }`

## Workflows
- `GET    /api/workflows` → `Workflow[]`
- `GET    /api/workflows/:id` → `Workflow`
- `POST   /api/workflows` (body `{name,description?,graph?}`) → `Workflow` (201)
- `PATCH  /api/workflows/:id` (partial `{name?,description?,graph?,status?}`) → `Workflow`
- `DELETE /api/workflows/:id` → `{ok:true}`
- `POST   /api/workflows/:id/run` (body `{input:string}`) → `{runId}` (202; 400 if no AI key)

**Workflow**: `{ id, name, description, graph: {nodes:Node[], edges:Edge[]}, status, created_at, updated_at }`
**Node**: `{ id, agent_id:string|null, label, role?, kind:'agent'|'start'|'end', decision?:boolean, position?:{x,y} }`
**Edge**: `{ id, from, to, when:'always'|'approved'|'rejected', label? }`

## Templates
- `GET  /api/templates` → `{key,name,description,agents:string[]}[]`
- `POST /api/templates/:key/load` → `Workflow` (instantiates agents + workflow; 201)

## Runs
- `GET /api/runs?workflow_id=` → `Run[]`
- `GET /api/runs/:id` → `Run & { steps:Step[], messages:Message[], logs:Log[] }`

**Run**: `{ id, workflow_id, input, status:'running'|'done'|'failed'|'needs_approval', result, est_cost_usd, tokens_in, tokens_out, started_at, ended_at }`
**Step**: `{ id, run_id, agent_id, node_id, seq, label, input, output, verdict, status, tool_calls(json string), tokens_in, tokens_out, cost_usd, started_at, ended_at }`

## Messages / Channels / Logs / Stats / Settings
- `GET   /api/messages?run_id=&channel_id=` → `Message[]`
  **Message**: `{ id, run_id, from_agent_id, to_agent_id, channel_id, direction:'agent'|'inbound'|'outbound', body, meta(json string), created_at }`
- `GET   /api/channels` → `Channel[]`  **Channel**: `{ id, type, name, bound_agent_id, status:'connected'|'disconnected', config, created_at }`
- `PATCH /api/channels/:id` (body `{bound_agent_id?:string|null, name?}`) → `Channel`
- `GET   /api/logs?run_id=` → `Log[]`  **Log**: `{ id, run_id, agent_id, level, message, created_at }`
- `GET   /api/stats` → `{ agents, agentsRunning, activeRuns, messagesToday, costToday }`
- `GET   /api/settings` → `{ runtime:{configured,opencodeAvailable,directllmAvailable,active}, models:{default,reviewer}, cost:{per1mInput,per1mOutput}, keys:{openai:boolean,telegram:boolean} }`
  (keys are presence booleans only — never the secret value)

## WebSocket — `/ws`
Server pushes JSON `AppEvent` objects (newest live state). Discriminated by `type`:
- `{type:'hello',at}`
- `{type:'agent.status', agentId, status}`
- `{type:'run.started', runId, workflowId, input}`
- `{type:'run.step', runId, step}`  (step = full Step row)
- `{type:'run.transition', runId, from, to, when}`
- `{type:'run.finished', runId, status, result?, cost?}`
- `{type:'message', message}`  (full Message row)
- `{type:'log', log}`  (full Log row)
- `{type:'cost', deltaUsd, total}`
- `{type:'channel.status', channelId, status}`
