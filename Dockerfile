FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY contract ./contract
COPY lib ./lib
COPY pipeline ./pipeline
COPY migrations ./migrations
COPY public ./public
COPY tests ./tests
COPY server.js ./
USER node
EXPOSE 4000
