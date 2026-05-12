import type { ElectrobunConfig } from "electrobun";
import packageJson from "./package.json";

export default {
  app: {
    name: "Campaign Compliance AI Desk",
    identifier: "com.campaigncompliance.desk",
    version: packageJson.version,
  },
  build: {
    bun: {
      entrypoint: "src/electrobun/index.ts",
    },
  },
} satisfies ElectrobunConfig;
