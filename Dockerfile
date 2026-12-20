# Backend-only Dockerfile for THE LAST SYSTEM Team API & Python Validation Service
# Zero npm dependencies — copies only server/index.mjs and its 5 pure-JS catalog/sandbox imports.
FROM node:22-alpine

WORKDIR /app

# Create minimal package.json with ESM type and persistent volume directory
RUN printf '{\n  "name": "the-last-system-api",\n  "version": "1.0.0",\n  "private": true,\n  "type": "module"\n}\n' > package.json \
  && mkdir -p /data /app/src/data /app/src/python /app/server \
  && chown -R node:node /app /data

COPY --chown=node:node server/index.mjs ./server/index.mjs
COPY --chown=node:node src/data/missionsCatalog.js ./src/data/missionsCatalog.js
COPY --chown=node:node src/data/pythonChallengesCatalog.js ./src/data/pythonChallengesCatalog.js
COPY --chown=node:node src/data/rpgEquipmentCatalog.js ./src/data/rpgEquipmentCatalog.js
COPY --chown=node:node src/data/progressionCatalog.js ./src/data/progressionCatalog.js
COPY --chown=node:node src/python/PythonSandbox.js ./src/python/PythonSandbox.js

USER node

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    TEAMS_DB_PATH=/data/teams-db.json \
    COOKIE_SECURE=1 \
    RATE_LIMIT_ENABLED=1

EXPOSE 8787

VOLUME ["/data"]

# Honors Railway's injected $PORT automatically (falls back to 8787 locally)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.API_PORT||process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.mjs"]
