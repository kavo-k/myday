FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
RUN npm ci
COPY client ./client
COPY server ./server
# Prisma needs a syntactically valid URL at generation time, but no database connection.
RUN POSTGRES_DATABASE_URL=postgresql://build:build@localhost:5432/myday npm run db:generate && npm run build
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
USER node
EXPOSE 8080
WORKDIR /app/server
CMD ["sh", "-c", "npm run db:migrate && exec node dist/index.js"]
