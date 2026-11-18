import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // /api/* is forwarded to the model backend by src/app/api/[...path]/route.ts
  // (BESS_API_URL, default http://127.0.0.1:8000), which also adds the backend key.
};

export default nextConfig;
