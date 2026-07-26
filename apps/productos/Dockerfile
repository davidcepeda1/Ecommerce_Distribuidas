FROM node:22-alpine
WORKDIR /workspace
RUN corepack enable
# Lockfile + frozen-lockfile: builds reproducibles (mismas versiones que en el repo).
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY proto ./proto
COPY apps/productos ./apps/productos
RUN pnpm install --frozen-lockfile --filter productos...
WORKDIR /workspace/apps/productos
RUN pnpm build
ENV NODE_ENV=production
CMD ["node", "dist/main.js"]
