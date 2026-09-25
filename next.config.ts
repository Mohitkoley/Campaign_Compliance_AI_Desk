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
  // Video comparison shells out to the ffmpeg binary that ffmpeg-static
  // downloads at install time. It is loaded with a runtime require, which
  // file tracing cannot follow, so it is listed explicitly.
  serverExternalPackages: ["ffmpeg-static"],
  outputFileTracingIncludes: {
    "/evidence/**": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
