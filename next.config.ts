import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "localhost:3000",
    "localhost:3200",
    "127.0.0.1:3000",
    "127.0.0.1:3200",
    "*.inc1.devtunnels.ms",
  ],
  experimental: {
    serverActions: {
      allowedOrigins: [
        "localhost:3000",
        "localhost:3200",
        "127.0.0.1:3000",
        "127.0.0.1:3200",
        "*.inc1.devtunnels.ms",
      ],
    },
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
