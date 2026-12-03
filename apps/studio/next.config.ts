import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// Monorepo kökündeki .env.local dosyasını Next.js ortamına otomatik yükle
const rootEnvPath = path.resolve(process.cwd(), "..", "..", ".env.local");
if (fs.existsSync(rootEnvPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(rootEnvPath);
}

const nextConfig: NextConfig = {
  transpilePackages: [
    "@studio/core",
    "@studio/providers",
    "@studio/remotion",
    "@studio/media-ffmpeg",
    "@studio/publishers",
  ],
  serverExternalPackages: [
    "@remotion/bundler",
    "@remotion/renderer",
    "esbuild",
  ],
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = config.externals || [];
      if (Array.isArray(config.externals)) {
        config.externals.push("node:sqlite");
      }
    }
    return config;
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
