# troonooz server image, for running it in the cloud (see deploy/README.md).
# Build: docker build -t troonooz .
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
# ffmpeg samples frames from uploaded videos; without it, raw video uploads need the browser to do it.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production \
    HOST=127.0.0.1 \
    PORT=8787 \
    TROONOOZ_DATA_DIR=/data
COPY package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY public ./public
# The scripts that take troonooz off the VPN and back (deploy/README.md): the server copies them out of the image.
COPY deploy/go-public.sh deploy/go-private.sh deploy/cleanup.sh ./deploy/
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
# Node itself (not npm) gets Docker's stop signal, so running reviews finish before a restart.
CMD ["node", "dist/index.js"]
