FROM node:24-slim

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001
ENV DATABASE_URL=/app/data/app.db

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src

RUN mkdir -p /app/data /app/uploads /app/tmp \
    && chown -R node:node /app/data /app/uploads /app/tmp

USER node

EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
