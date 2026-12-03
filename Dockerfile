FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    chromium \
    ca-certificates \
    fonts-noto \
    fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
COPY apps/studio/package.json apps/studio/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/providers/package.json packages/providers/package.json
COPY packages/remotion/package.json packages/remotion/package.json
COPY packages/media-ffmpeg/package.json packages/media-ffmpeg/package.json
COPY packages/publishers/package.json packages/publishers/package.json

RUN npm install
COPY . .
RUN npm --workspace @studio/web run build

EXPOSE 3000
CMD ["npm", "--workspace", "@studio/web", "run", "start"]
