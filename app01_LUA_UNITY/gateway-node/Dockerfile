FROM node:22-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY src ./src

ENV PORT=4000
ENV ORCHESTRATOR_URL=http://orchestrator-py:8000

EXPOSE 4000

CMD ["node", "src/index.js"]
