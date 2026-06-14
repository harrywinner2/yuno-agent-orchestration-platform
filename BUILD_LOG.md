# Build Log — Yuno AI Agent Orchestration Platform

A running log of meaningful decisions and phase transitions. One line per entry.

## Intake & decisions
- 2026-06-14 — Source PRD: `project_yuno.pdf` (company: Yuno). Product: AI Agent Orchestration Platform.
- 2026-06-14 — Preflight OK: git, gh (harrywinner2), node v20, npm 11, ffmpeg present; wrangler/railway/vercel available. WARN: no headless-browser MCP (Phase 2 style-capture, live browser-verify, and Phase 5 screen-record will degrade to script + manual/gif). WARN: no app AI key in env yet (collected at intake → untracked `.env`).
- 2026-06-14 — Decision (user): Runtime engine = **OpenCode**, behind an `AgentRuntime` adapter, with a `DirectLLM` (OpenAI) fallback so tests + demo never hard-depend on the opencode binary.
- 2026-06-14 — Decision (user): External channel = **Telegram** (BotFather token, long-polling — works fully local, no public webhook needed).
- 2026-06-14 — Decision (user): Delivery = **local-first single command** + best-effort **Railway** deploy.
- 2026-06-14 — Decision (me): Stack = Node.js + TypeScript backend (Express REST + `ws` WebSocket + better-sqlite3), React + Vite + Tailwind + React Flow frontend. Boring, well-trodden, deploys cleanly. Rationale recorded in README.
- 2026-06-14 — Output dir: `yuno/agent-orchestration-platform`.

## Phases
- 2026-06-14 — Phase 1: wrote `docs/PRD-expanded.md` (9-screen inventory, data model, AI surface, acceptance criteria).
- 2026-06-14 — Phase 2: `design/style-guide.md` — dark control-room palette derived from the PRD's navy (no client URL / browser MCP to capture).
- 2026-06-14 — Phase 3: `ui/mockup.html` (subagent) — single 96K self-contained file, all 9 screens, wired nav, hand-drawn workflow graph with reject loop.
- 2026-06-14 — Phase 4a: backend — AgentRuntime adapter (OpenCode + DirectLLM fallback), SQLite persistence, workflow graph engine w/ configurable feedback loop, real tools, guardrails/rules/memory/skills/schedules, WebSocket hub, zod REST API, 2 seed templates. Boot smoke test passed.
- 2026-06-14 — Phase 4c: Telegram channel (grammy long-polling) folded into backend; inbound→bound agent→reply, persisted + live.
- 2026-06-14 — Phase 4d: vitest — 5 tests pass (agent CRUD, message delivery, full workflow incl. reject→approve loop with deterministic fake runtime).
- 2026-06-14 — Phase 4b: frontend (subagent) — React+Vite+Tailwind+React Flow, 9 screens, single live WS hook, typed API client. typecheck + build pass; verified backend serves built SPA with deep-route fallback.
- 2026-06-14 — Secret guard caught a dummy `sk-test-...` fixture in vitest.config.ts; scrubbed (not a real key) and amended history before any push.
- 2026-06-14 — Repo (user-authorized public): https://github.com/harrywinner2/yuno-agent-orchestration-platform — pushed on `main`, secret-guard green.
- 2026-06-14 — Deploy (Railway) + Phase 5 real demo are PENDING the user's OPENAI_API_KEY (+ optional TELEGRAM_BOT_TOKEN). User chose "deploy once keys given." Demo video degraded: no headless-browser MCP connected, so automated screen-record isn't available — will produce TTS narration + script and capture what's possible.
- 2026-06-14 — Phase 4e: root single-command run (`./setup.sh` + `npm start` / `npm run dev`), Dockerfile + docker-compose (one-command), railway.json, human-sounding README (architecture diagram, OpenCode justification, extension guides).

## Phase 1 — Expand PRD
