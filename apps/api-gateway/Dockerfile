FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable

FROM base AS deps
COPY package*.json ./
COPY apps/api-gateway/package.json ./apps/api-gateway/
COPY tooling/tsconfig/package.json ./tooling/tsconfig/
RUN npm ci --workspace=@nexamind/api-gateway --include-workspace-root

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY apps/api-gateway ./apps/api-gateway
COPY tooling/tsconfig ./tooling/tsconfig
WORKDIR /app/apps/api-gateway
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
COPY --from=builder /app/apps/api-gateway/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
EXPOSE 4000
CMD ["node", "dist/server.js"]
