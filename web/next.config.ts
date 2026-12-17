import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // A message on the Code page carries up to four screenshots (lib/code.ts IMAGES_MAX_BYTES); Vercel takes 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: '4mb' } },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
