# Single-image build: compile the web UI, then run the Node server which serves
# both the API/WebSocket and the static UI from one port.
FROM node:20-bookworm-slim AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:20-bookworm-slim AS server
WORKDIR /app
# better-sqlite3 ships prebuilds; build tools are a safety net for native rebuilds.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY server/package*.json ./server/
# include dev deps: the server runs via tsx (a devDependency). NODE_ENV is set at runtime by the host.
RUN cd server && npm ci --include=dev
COPY server/ ./server/
COPY --from=web /app/web/dist ./web/dist
# data dir for the SQLite file (mount a volume in prod to persist)
RUN mkdir -p server/data
EXPOSE 8787
ENV PORT=8787
ENV DATABASE_PATH=/app/server/data/yuno.sqlite
CMD ["npm", "--prefix", "server", "start"]
