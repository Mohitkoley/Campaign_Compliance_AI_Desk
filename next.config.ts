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
      // A bulk batch posts up to 25 creatives through a server action, well
      // past the 1MB default. The storage bucket caps each file at 50MB.
      bodySizeLimit: "60mb",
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
