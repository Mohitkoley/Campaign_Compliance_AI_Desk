#!/usr/bin/env node
/**
 * Temporary one-off repair: strip uncited_claim / needs_legal_review over-quota
 * tags from MCMC advertisement cases so per-actionable-category quotas stay <=30.
 * Overwrites scripts/build-benchmark-v2.mjs in place. Safe: asserts each pattern
 * was found at least the expected number of times before writing.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const p = path.join(process.cwd(), "scripts", "build-benchmark-v2.mjs");
let src = readFileSync(p, "utf8");

const RULES = [
  {
    desc: "strip uncited_claim from single-pair MCMC ads",
    find: `risk_categories: ["mcmc_review_likely_required", "uncited_claim"],`,
    repl: `risk_categories: ["mcmc_review_likely_required"],`,
    min: 6,
  },
  {
    desc: "strip uncited_claim+needs_legal_review from triple MCMC ads",
    find: `risk_categories: ["mcmc_review_likely_required", "uncited_claim", "needs_legal_review"],`,
    repl: `risk_categories: ["mcmc_review_likely_required"],`,
    min: 2,
  },
  {
    desc: "strip needs_legal_review from official-account MCMC ad",
    find: `risk_categories: ["mcmc_review_likely_required", "official_account_disclosure_needed", "needs_legal_review"],`,
    repl: `risk_categories: ["mcmc_review_likely_required", "official_account_disclosure_needed"],`,
    min: 1,
  },
];

for (const r of RULES) {
  const count = src.split(r.find).length - 1;
  if (count < r.min) {
    console.error(`EXPECTED >=${r.min} occurrences of ${r.find}, found ${count}. ABORTING.`);
    process.exit(1);
  }
  src = src.split(r.find).join(r.repl);
  console.log(`ok: ${r.desc} (${count} replaced)`);
}

writeFileSync(p, src);
console.log("WROTE", p);
