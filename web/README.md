# Yuno Orchestrator — Web frontend

Production React UI for the Yuno AI Agent Orchestration Platform. Vite + React 18 +
TypeScript, Tailwind (style-guide tokens as CSS variables), React Router v6, and React Flow
for the workflow builder. Talks to the backend over a typed REST client (`src/api.ts`) and a
shared WebSocket hook (`src/useLiveEvents.ts` / `src/live.tsx`).

## Scripts
- `npm run dev` — Vite dev server on :5173, proxies `/api` and `/ws` → `http://localhost:8787`.
- `npm run build` — typecheck (`tsc -b`) then `vite build` → `dist/` (served by the backend in prod).
- `npm run typecheck` — `tsc --noEmit`.
- `npm run preview` — preview the production build.

## Running locally
1. Start the backend from the repo root: `cd server && PORT=8787 npx tsx src/index.ts`
   (seeds agents + the Dev/Research pipelines; no AI key needed to browse).
2. `cd web && npm install && npm run dev`, open http://localhost:5173.

App code uses **relative** `/api` and `/ws` paths only — no hardcoded host — so the same build
works behind the dev proxy and when the backend serves `web/dist` from the same origin. Secrets
never reach the browser; `/settings` shows key **presence** booleans only.

## Routes
`/` Dashboard · `/agents` · `/agents/:id` · `/workflows` · `/workflows/:id` (React Flow builder)
· `/runs/:id` · `/channels` · `/messages` · `/settings`.
