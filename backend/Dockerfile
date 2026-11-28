# ApexVault Backend API — Production Container (Node 20 Alpine)
FROM node:20-alpine

WORKDIR /app

# Install production dependencies only (skips devDependencies like nodemon)
COPY package.json package-lock.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

# Copy backend source with non-root ownership
COPY --chown=node:node . .

ENV NODE_ENV=production
ENV PORT=3002

# Run as non-root user for container hardening
USER node

EXPOSE 3002

# Built-in Docker healthcheck for automated crash detection & TTR measurement
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3002/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "index.js"]
