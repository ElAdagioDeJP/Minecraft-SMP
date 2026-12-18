# syntax=docker/dockerfile:1
# Venecoland Remaster — apps/invitation (Next.js standalone, puerto 8771, pnpm)
FROM node:24-bookworm-slim AS builder
WORKDIR /app
# pnpm: Corepack si existe en la imagen; si no, binario standalone oficial.
RUN corepack enable 2>/dev/null || (mkdir -p /usr/local/bin && curl -fsSL https://github.com/pnpm/pnpm/releases/download/v10.28.2/pnpm-linux-x64 -o /usr/local/bin/pnpm && chmod +x /usr/local/bin/pnpm)
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8771 HOSTNAME=127.0.0.1

# Corre como root a proposito: necesita escribir SQLite, el token y el salt en
# /opt/venecoland-invite, que docker-compose.yml monta desde el host.
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
# Si el standalone queda anidado, se aplana para que server.js quede en /app.
RUN if [ ! -f server.js ]; then \
      server="$(find . -maxdepth 6 -type f -name server.js -not -path '*/node_modules/*' | head -n 1)"; \
      test -n "$server"; \
      dir="$(dirname "$server")"; \
      cp -a "$dir"/. ./; \
      rm -rf "$dir"; \
    fi
COPY --from=builder /app/.next/static ./.next/static

EXPOSE 8771
CMD ["node", "server.js"]
