# --- Abhängigkeiten (mit Build-Werkzeugen, falls es für die Architektur kein fertiges SQLite-Modul gibt)
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

# --- Build
FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# --- Laufzeit
FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 DATA_DIR=/data
# Wird vom Image-Build gesetzt; beim Bauen auf dem eigenen Rechner bleibt beides leer
ARG GIT_SHA=""
ARG RELEASE=""
ENV GIT_SHA=$GIT_SHA RELEASE=$RELEASE
RUN mkdir /data /backups && chown node:node /data /backups
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/drizzle ./drizzle
COPY --chown=node:node LICENSE THIRD-PARTY-LICENSES.txt ./
# Notfallbefehl bei vergessenem Passwort: docker exec heimathafen node reset-password.mjs <E-Mail>
COPY --chown=node:node scripts/reset-password.mjs ./
USER node
VOLUME /data
EXPOSE 3000
CMD ["node", "server.js"]
