# Build from repository root: docker build -f apps/mcp/lab/Dockerfile .
FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm --filter deckpal-mcp... --filter @deckpal/sim --filter deckpal install --frozen-lockfile
ENV NODE_ENV=production LAB_BIND_HOST=0.0.0.0
USER node
EXPOSE 3705
CMD ["node","--import","tsx","apps/mcp/lab/server.ts"]
