FROM node:22-slim

WORKDIR /app

# Install root, backend, and frontend dependencies
COPY package*.json ./
COPY backend/package*.json ./backend/
COPY frontend/package*.json ./frontend/

RUN npm ci && npm --prefix backend ci && npm --prefix frontend ci

# Copy application source
COPY . .

# Build TypeScript backend and Vite React SPA
RUN npm run build

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000
ENV HTTPS=false

EXPOSE 4000

CMD ["npm", "start"]
