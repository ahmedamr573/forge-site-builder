FROM node:22-alpine
WORKDIR /app
RUN apk add --no-cache git
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV DATA_DIR=/data PORT=3000
# Mount a persistent disk/volume at /data on your host
EXPOSE 3000
CMD ["node", "server.js"]
