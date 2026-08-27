import path from "node:path";
import { printFindings, scanPaths } from "./security-scan-lib.mjs";

const entries = process.argv.slice(2);
if (!entries.length) throw new Error("Provide at least one artifact path to scan.");

const distAllowlist = [
  /^index\.html$/,
  /^THIRD_PARTY_NOTICES\.txt$/,
  /^ambassador-runtime-config\.js$/,
  /^release-id\.txt$/,
  /^favicon\.ico$/,
  /^apple-touch-icon\.png$/,
  /^og-ambassador-v2\.png$/,
  /^assets\/index-[A-Za-z0-9_-]+\.(?:css|js)$/,
  /^assets\/bitunix-logo\.png$/,
  /^assets\/ambassador-cyber-network-v2\.png$/,
  /^assets\/community\/telegram-(?:india|latam|philippines|thailand)\.svg$/,
];
const intakeAllowlist = new Set(["app.mjs", "server.mjs", "package.json", "package-lock.json"]);

const findings = await scanPaths(entries, async (root, target, currentFindings) => {
  const rootName = path.basename(root);
  const relative = path.relative(root, target).split(path.sep).join("/");
  if (rootName === "dist" && !distAllowlist.some((pattern) => pattern.test(relative))) {
    currentFindings.push(`${relative}: file is not on the public dist allowlist`);
  }
  if (rootName === "public-intake" && !intakeAllowlist.has(relative)) {
    currentFindings.push(`${relative}: file is not on the public intake release allowlist`);
  }
});

if (findings.length) {
  printFindings("[public artifact scan] FAILED", findings);
  process.exit(1);
}
console.log("[public artifact scan] passed: allowlisted files only; no private routes, implementation tokens, active SVG content, source maps, credential files, or PNG metadata findings.");
