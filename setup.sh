#!/usr/bin/env bash
# One-command setup for the Yuno Orchestrator (local).
#   ./setup.sh         -> install everything + build the web UI
# Then:
#   npm start          -> serve the whole app on http://localhost:8787
#   npm run dev        -> hot-reloading dev (server :8787 + Vite :5173)
set -euo pipefail
cd "$(dirname "$0")"

echo "▸ Yuno Orchestrator setup"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "  created .env from .env.example — add your OPENAI_API_KEY (and optional TELEGRAM_BOT_TOKEN) to run agents."
fi

echo "▸ installing root tooling"
npm install --silent

echo "▸ installing server + web deps and building the UI (this takes a minute)"
npm run setup

echo
echo "✓ Setup complete."
echo "  1) Put your OPENAI_API_KEY in .env  (required to actually run agents)"
echo "  2) Optional: add TELEGRAM_BOT_TOKEN from @BotFather to enable the chat channel"
echo "  3) Run:  npm start        then open http://localhost:8787"
echo "     (or:  npm run dev      for hot reload during development)"
