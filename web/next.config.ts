import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  rewrites: async () => [{ source: '/mga-reel', destination: '/mga-reel.html' }],
  // The most Vercel lets one request carry; the text boxes have no limit of their own (lib/send.ts).
  experimental: { serverActions: { bodySizeLimit: '4.5mb' } },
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
