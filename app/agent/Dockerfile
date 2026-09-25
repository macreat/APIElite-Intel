FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:20-alpine
WORKDIR /app
RUN addgroup -S agent && adduser -S agent -G agent

ENV NODE_ENV=production
ENV AGENT_MODE=dry-run
ENV DATA_DIR=/data

# Playwright and clipboardy are optional dependencies for the desktop mode
# that only runs on the business PC; the container always runs dry-run, so
# they are intentionally left out of the production image.
COPY package.json package-lock.json* ./
RUN npm install --omit=dev --omit=optional

COPY --from=build /app/dist ./dist

RUN mkdir -p /data && chown -R agent:agent /app /data
USER agent

CMD ["node", "dist/index.js"]
