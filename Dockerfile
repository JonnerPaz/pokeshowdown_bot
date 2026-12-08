FROM node:26-slim AS builder

WORKDIR /app

RUN npm install -g pnpm@10.16.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm run prisma:generate && pnpm run build

FROM node:26-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

RUN npm install -g pnpm@10.16.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile --ignore-scripts

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma/migrations ./prisma/migrations
COPY --from=builder /app/scripts/migrate-sql.mjs ./scripts/migrate-sql.mjs
COPY --from=builder /app/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x /app/docker-entrypoint.sh

EXPOSE 5000

CMD ["/app/docker-entrypoint.sh"]
