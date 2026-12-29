FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci
COPY app ./app
COPY tsconfig.json .
RUN npm run build
USER node
CMD ["npm","start"]
