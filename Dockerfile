FROM oven/bun:1
WORKDIR /app
RUN mkdir -p /data
COPY package.json ./
COPY . .
RUN bun install --frozen-lockfile 2>/dev/null || true
ENV DATA_DIR=/data
EXPOSE 3000
CMD ["bun", "server.js"]