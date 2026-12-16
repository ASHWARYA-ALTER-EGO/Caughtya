# Caughtya: one container serves the game and the web app.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY . .
# Baked into the web app while it builds. Hosts like Railway only pass a variable to the build if it is named here.
ARG VITE_TURNSTILE_SITEKEY
ARG VITE_OPERATOR_NAME
ARG VITE_CONTACT_EMAIL
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/shared ./shared
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist
RUN npm ci --omit=dev
WORKDIR /app/server
ENV CLIENT_DIST=/app/client/dist
# No VOLUME line: Railway refuses to build with one. Attach a volume at /data in the host's settings instead.
EXPOSE 8080
HEALTHCHECK CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" || exit 1
CMD ["node", "dist/index.js"]
