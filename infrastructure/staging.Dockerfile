FROM node:24.17.0-bookworm-slim AS dependencies
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY apps/server/package.json apps/server/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY packages/game-engine/package.json packages/game-engine/
RUN npm ci
FROM dependencies AS web
COPY apps/mobile/ apps/mobile/
COPY packages/shared/ packages/shared/
COPY tsconfig.base.json ./
WORKDIR /app/apps/mobile
ENV GOING_ONCE_WEB_BETA=1 EXPO_PUBLIC_API_URL=https://going-once.adam-automation.com CI=1
RUN ../../node_modules/.bin/expo export --platform web --max-workers 1 --output-dir /tmp/play

FROM dependencies AS api
COPY packages/ packages/
COPY apps/server/ apps/server/
COPY --from=web /tmp/play/ apps/server/public/play/
RUN npm run db:generate
ENV NODE_ENV=production HOST=0.0.0.0
USER node
WORKDIR /app/apps/server
CMD ["node","src/index.ts"]

