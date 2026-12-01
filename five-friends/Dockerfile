FROM node:24-alpine
WORKDIR /app
COPY server.mjs entry-gate.mjs table-api.mjs ./
COPY game ./game
COPY public ./public
COPY REACT* ./
ENV NODE_ENV=production
CMD ["node","server.mjs"]
