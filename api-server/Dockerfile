FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/api-server
COPY api-server/package*.json ./
RUN npm ci --omit=dev
COPY shared /app/shared
COPY api-server/src ./src
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1
CMD ["node", "src/server.js"]
