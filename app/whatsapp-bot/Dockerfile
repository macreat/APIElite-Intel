FROM node:20-alpine AS build
WORKDIR /app
# Baileys pulls one dependency straight from git.
RUN apk add --no-cache git
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
RUN mkdir -p /data/auth && chown -R node:node /data
USER node
EXPOSE 9310
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1:9310/health >/dev/null || exit 1
CMD ["node", "dist/index.js"]
