import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const supportedEnvironments = new Set(["development", "preview", "production", "test"]);

export function resolveAppEnv() {
  const rawEnv =
    process.env.APP_ENV || process.env.VERCEL_TARGET_ENV || process.env.VERCEL_ENV || process.env.NODE_ENV;
  const normalized = (rawEnv || "development").toLowerCase();

  if (normalized === "prod") return "production";
  if (normalized === "dev") return "development";
  if (supportedEnvironments.has(normalized)) return normalized;

  return "development";
}

export function projectEnvFiles(appEnv = resolveAppEnv()) {
  return [".env", `.env.${appEnv}`, ".env.local", `.env.${appEnv}.local`];
}

export function parseEnvFile(filePath) {
  const values = {};

  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;

    const [key, ...rest] = trimmed.split("=");
    const value = rest.join("=").trim().replace(/^["']|["']$/g, "");
    values[key.trim()] = value;
  }

  return values;
}

export function loadProjectEnv({ appEnv = resolveAppEnv(), rootDir = process.cwd() } = {}) {
  const shellKeys = new Set(Object.keys(process.env));
  const loadedFiles = [];

  for (const fileName of projectEnvFiles(appEnv)) {
    const filePath = path.join(rootDir, fileName);
    if (!existsSync(filePath)) continue;

    loadedFiles.push(fileName);
    const values = parseEnvFile(filePath);
    for (const [key, value] of Object.entries(values)) {
      if (!shellKeys.has(key)) {
        process.env[key] = value;
      }
    }
  }

  return { appEnv, loadedFiles };
}
