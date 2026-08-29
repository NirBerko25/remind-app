FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY ALZHEIMER_RULES.md ./

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "src/index.js"]
