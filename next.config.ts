import { withSentryConfig } from "@sentry/nextjs/config";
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

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "brainovatech",

  project: "javascript-nextjs",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // Enables automatic instrumentation of Vercel Cron Jobs from vercel.json.
  // This supports App Router route handlers and both Webpack and Turbopack.
  _experimental: {
    vercelCronsMonitoring: true,
  },

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: "/monitoring",

  webpack: {
    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
