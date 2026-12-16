# Slice 87: the hosted workspace, one container on Render (render.yaml).
# Build: the workspace's dependencies (dev dependencies too: the host runs on tsx) and the
# web app's hosted build. Run: tini as PID 1, so SIGTERM reaches the host's clean shutdown.
FROM node:22-bookworm-slim AS build
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter web exec ng build --configuration production,hosted

FROM node:22-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends tini \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app /app
# PORT is ignored on purpose (apps/prototype-host/main.ts); the port is CWM_HOST_PORT.
ENV CWM_MODE=hosted \
    CWM_HOST_PORT=10000 \
    CWM_DATA_FILE=/app/data/data.json
EXPOSE 10000
WORKDIR /app/apps/prototype-host
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "--import", "tsx", "main.ts"]
