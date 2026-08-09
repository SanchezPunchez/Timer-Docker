FROM node:24-bookworm-slim AS build

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime

LABEL org.opencontainers.image.title="Arbeitszeit Timer" \
      org.opencontainers.image.description="Lokale Arbeitszeiterfassung für Docker und Unraid" \
      org.opencontainers.image.source="https://github.com/SanchezPunchez/Timer-Docker"

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4174 \
    APP_DIST_DIR=/app/dist \
    APP_DATA_DIR=/data \
    PUID=99 \
    PGID=100 \
    TZ=Europe/Berlin

RUN apt-get update \
    && apt-get install -y --no-install-recommends gosu tzdata \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app /data

WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./package.json
COPY server ./server
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN chmod 755 /usr/local/bin/docker-entrypoint.sh

VOLUME ["/data"]
EXPOSE 4174

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "server/healthcheck.mjs"]

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server/server.mjs"]
