import { spawnSync } from "node:child_process";

const result = spawnSync("npx", ["playwright", "test", "--project=setup"], {
  stdio: "inherit",
  env: {
    ...process.env,
    PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH ?? ""}`,
  },
});

process.exit(result.status ?? 1);
