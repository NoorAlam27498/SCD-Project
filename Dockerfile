# Dockerfile
FROM node:20-alpine

WORKDIR /app

# Install dependencies (production only)
COPY package*.json ./
RUN npm install --production

# Copy application code
COPY . .

# Set environment
ENV NODE_ENV=production

# Create backups folder dynamically (if required)
RUN mkdir -p /app/backups

# Start the app
CMD ["node", "main.js"]

