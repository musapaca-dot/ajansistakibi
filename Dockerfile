# Tek konteyner: API + derlenmiş arayüz
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY . .
RUN npm run build -w web && npm run build -w server

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 WEB_DIST=/app/web/dist UPLOAD_DIR=/data/uploads
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --omit=dev -w server && npm cache clean --force
COPY --from=build /app/server/dist server/dist
COPY server/migrations server/migrations
COPY --from=build /app/web/dist web/dist
VOLUME /data
EXPOSE 3000
WORKDIR /app/server
CMD ["node", "dist/src/index.js"]
