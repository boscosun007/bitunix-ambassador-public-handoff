import { lstat, readdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { printFindings, scanPaths } from "./security-scan-lib.mjs";

const projectRoot = process.cwd();
const execFileAsync = promisify(execFile);
const forbiddenPathPatterns = [
  /(?:^|\/)app\/(?:admin|ambassador|api)(?:\/|$)/i,
  /(?:^|\/)lib\/server(?:\/|$)/i,
  /(?:^|\/)public\/assets\/tutorial(?:\/|$)/i,
  /(?:^|\/)(?:partner-openapi|partner-api)(?:[./_-]|$)/i,
];
const publicAssetAllowlist = new Set([
  "THIRD_PARTY_NOTICES.txt",
  "ambassador-runtime-config.js",
  "apple-touch-icon.png",
  "favicon.ico",
  "og-ambassador-v2.png",
  "assets/ambassador-cyber-network-v2.png",
  "assets/bitunix-logo.png",
  "assets/community/telegram-india.svg",
  "assets/community/telegram-latam.svg",
  "assets/community/telegram-philippines.svg",
  "assets/community/telegram-thailand.svg",
]);

const findings = await scanPaths([projectRoot], async (root, target, currentFindings) => {
  const relative = path.relative(root, target).split(path.sep).join("/");
  if (relative.startsWith("dist/") || relative.startsWith("node_modules/")) return;
  for (const pattern of forbiddenPathPatterns) {
    if (pattern.test(relative)) currentFindings.push(`${relative}: private path is not allowed in the public repository`);
  }
  if (relative.startsWith("public/")) {
    const publicRelative = relative.slice("public/".length);
    if (!publicAssetAllowlist.has(publicRelative)) currentFindings.push(`${relative}: public asset is not on the explicit allowlist`);
  }
});

const { stdout: trackedOutput } = await execFileAsync("git", ["ls-files", "-z"], {
  cwd: projectRoot,
  encoding: "utf8",
  maxBuffer: 4 * 1024 * 1024,
});
for (const trackedPath of trackedOutput.split("\0").filter(Boolean)) {
  if (/(?:^|\/)(?:dist|node_modules|outputs|work)(?:\/|$)/.test(trackedPath)) {
    findings.push(`${trackedPath}: generated or ignored directory content must never be tracked`);
  }
  if (/\.(?:pem|key|p12|pfx|jks)$/i.test(trackedPath)) {
    findings.push(`${trackedPath}: tracked credential file type is not allowed`);
  }
}

async function checkPublicDirectories(directory, prefix = "") {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = `${prefix}${entry.name}`;
    const target = path.join(directory, entry.name);
    const stats = await lstat(target);
    if (stats.isSymbolicLink()) findings.push(`public/${relative}: symlink is not allowed`);
    if (entry.isDirectory()) await checkPublicDirectories(target, `${relative}/`);
  }
}
await checkPublicDirectories(path.join(projectRoot, "public"));

if (findings.length) {
  printFindings("[public repository scan] FAILED", [...new Set(findings)]);
  process.exit(1);
}
console.log("[public repository scan] passed: public assets are allowlisted and no private source paths or sensitive findings were detected.");
