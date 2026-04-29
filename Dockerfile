# syntax=docker/dockerfile:1
FROM node:20-bullseye

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential python3 \
    && rm -rf /var/lib/apt/lists/*

RUN npm install -g serve@14.2.1 concurrently@9.0.0

COPY server/package*.json server/
RUN cd server && npm ci --omit=dev

COPY client/package*.json client/
RUN cd client && npm ci

COPY server server
COPY client client

RUN cd client && npm run build
RUN cd client && npm prune --omit=dev

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000 5000

ENV NODE_ENV=production \
    CLIENT_PORT=3000 \
    SERVER_PORT=5000

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
