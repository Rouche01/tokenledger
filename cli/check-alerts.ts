/**
 * Evaluate alert rules and deliver via configured notifiers.
 *
 *   npm run alerts:check
 */
import { runAlertChecks } from "../src/lib/alerts/runner";

async function main() {
  const summary = await runAlertChecks();
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
