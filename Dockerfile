FROM oven/bun:1
WORKDIR /app
COPY package.json ./
COPY . .
RUN bun install --frozen-lockfile 2>/dev/null || true
EXPOSE 3000
CMD ["bun", "server.js"]