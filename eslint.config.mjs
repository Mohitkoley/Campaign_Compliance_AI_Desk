import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".vercel/**",
    ".graphify-venv/**",
    ".graphify-corpus/**",
    "graphify-out/**",
    "playwright-report/**",
    "test-results/**",
    ".npm-cache/**",
    ".npm-logs/**",
    "out/**",
    "build/**",
    "artifacts/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
