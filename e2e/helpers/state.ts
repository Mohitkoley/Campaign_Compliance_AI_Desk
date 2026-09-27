import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const authDir = resolve(process.cwd(), "e2e/.auth");
export const userStorageStatePath = resolve(authDir, "user.json");
export const adminStorageStatePath = resolve(authDir, "platform-admin.json");
export const e2eStatePath = resolve(authDir, "state.json");

export type E2eAccount = {
  email: string;
  password: string;
  fullName: string;
  userId?: string | null;
  organizationId?: string | null;
};

export type E2eState = {
  runId: string;
  supabaseUrl: string;
  supabaseRef: string | null;
  hasServiceRole: boolean;
  user: E2eAccount;
  platformAdmin: E2eAccount;
  platformAdminAvailable: boolean;
  manager?: E2eAccount;
  reviewer?: E2eAccount;
};

export function readE2eState(): E2eState {
  if (!existsSync(e2eStatePath)) {
    throw new Error(`E2E state file not found: ${e2eStatePath}`);
  }

  return JSON.parse(readFileSync(e2eStatePath, "utf8")) as E2eState;
}
