#!/usr/bin/env node
/**
 * Imports all 3 LendLoop workflows into the running `lendloop-n8n` Docker container.
 * Uses `--separate --input=/workflows` so each exported JSON remains a standard
 * single-workflow object compatible with both n8n UI import and CLI import.
 */
import { execFileSync } from "node:child_process";

console.log("Importing all workflows from /workflows into lendloop-n8n...");
execFileSync(
  "docker",
  [
    "compose",
    "exec",
    "-T",
    "n8n",
    "n8n",
    "import:workflow",
    "--separate",
    "--input=/workflows",
  ],
  { stdio: "inherit" }
);

console.log(
  "\nDone. Open http://localhost:5678, activate Workflows 01 and 02, and verify Settings -> Error Workflow points to 'LendLoop 03 - Error Handler'."
);
