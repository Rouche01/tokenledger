/**
 * Evaluate alert rules and deliver via configured notifiers.
 * Evaluates all organizations by default, or pass `--org <slug>` for one org.
 *
 *   npm run alerts:check
 *   npm run alerts:check -- --org personal
 */
import { resolveOrganizationIdBySlug } from "../src/lib/auth/org";
import { runAlertChecks } from "../src/lib/alerts/runner";

function arg(name: string): string | undefined {
  const argv = process.argv.slice(2);
  const eq = argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const i = argv.indexOf(name);
  if (i >= 0 && argv[i + 1] && !argv[i + 1]!.startsWith("--")) {
    return argv[i + 1];
  }
  return undefined;
}

async function main() {
  const orgSlug = arg("--org");
  let organizationId: string | undefined;
  if (orgSlug) {
    const resolved = resolveOrganizationIdBySlug(orgSlug);
    if (!resolved) {
      console.error(`Unknown organization slug: ${orgSlug}`);
      process.exitCode = 1;
      return;
    }
    organizationId = resolved;
  }

  const summary = await runAlertChecks({ organizationId });
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
