FROM node:22-bookworm-slim AS build
WORKDIR /srv
COPY package*.json ./
COPY apps/api/package.json apps/api/
RUN npm ci
COPY apps/api/src apps/api/src
COPY apps/api/tsconfig.json apps/api/
RUN npm run build && npm prune --omit=dev
FROM node:22-bookworm-slim
WORKDIR /srv
COPY --from=build /srv/node_modules node_modules
COPY --from=build /srv/apps/api/dist apps/api/dist
COPY apps/api/package.json apps/api/
COPY clients/web clients/web
USER node
ENV HOST=0.0.0.0 PORT=4000
EXPOSE 4000
CMD ["node","apps/api/dist/server.js"]
