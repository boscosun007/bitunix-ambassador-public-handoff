import { readFile, readdir, lstat } from "node:fs/promises";
import path from "node:path";
import { inflateSync } from "node:zlib";

const textExtensions = new Set([
  "", ".css", ".env", ".example", ".html", ".js", ".json", ".log", ".md",
  ".conf", ".ini", ".lock", ".mjs", ".npmrc", ".properties", ".sh", ".sql",
  ".svg", ".toml", ".ts", ".tsx", ".txt", ".xml", ".yaml", ".yml",
]);
const ignoredDirectories = new Set([".git", "dist", "node_modules", "outputs", "work"]);
const forbiddenFragments = [
  ["/api/", "ambassador-auth"].join(""),
  ["/api/", "ambassador-accounts"].join(""),
  ["/api/", "partner-connection"].join(""),
  ["/api/", "partner-performance"].join(""),
  ["ADMIN", "_REVIEW_KEY"].join(""),
  ["CREDENTIALS", "_ENCRYPTION_KEY"].join(""),
  ["password", "Hash"].join(""),
  ["apiSecret", "Encrypted"].join(""),
  ["Portal", "Link"].join(""),
  ["ambassador", "PortalOrigin"].join(""),
  ["ambassador", "PortalUrl"].join(""),
  ["PUBLIC_AMBASSADOR", "_PORTAL_ORIGIN"].join(""),
  ["header", "-account-link"].join(""),
  ["header", "-progress-link"].join(""),
  ["data-portal", "-available"].join(""),
  ["Open an ambassador", " account"].join(""),
];
const secretPatterns = [
  { label: "private key block", expression: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: "GitHub access token", expression: /gh[pousr]_[A-Za-z0-9]{20,}/ },
  { label: "GitLab access token", expression: /glpat-[A-Za-z0-9_-]{20,}/ },
  { label: "AWS access key", expression: /AKIA[0-9A-Z]{16}/ },
  { label: "Google API key", expression: /AIza[0-9A-Za-z_-]{35}/ },
  { label: "Slack access token", expression: /xox[baprs]-[A-Za-z0-9-]{20,}/ },
  { label: "generic API secret", expression: /\bsk-[A-Za-z0-9_-]{24,}\b/ },
];
const allowedExampleDatabaseUrls = new Set([
  "postgresql://bitunix_ambassador_public:REPLACE_WITH_STRONG_PASSWORD@127.0.0.1:5432/bitunix_ambassador",
]);

function normalizedRelative(root, target) {
  return path.relative(root, target).split(path.sep).join("/") || path.basename(target);
}

function scanText(relativePath, content, findings) {
  for (const fragment of forbiddenFragments) {
    if (content.includes(fragment)) findings.push(`${relativePath}: contains private implementation token ${fragment}`);
  }
  for (const { label, expression } of secretPatterns) {
    if (expression.test(content)) findings.push(`${relativePath}: possible ${label}`);
  }
  for (const match of content.matchAll(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi)) {
    if (!allowedExampleDatabaseUrls.has(match[0])) {
      findings.push(`${relativePath}: possible real database URL`);
    }
  }
  if (/["']\/admin(?:[/?#"'])/i.test(content)) findings.push(`${relativePath}: contains private /admin route`);
  if (/["']\/ambassador(?:[/?#"'])/i.test(content)) findings.push(`${relativePath}: contains private /ambassador route`);
}

function scanSvg(relativePath, content, findings) {
  const forbiddenElements = content.match(/<(?:script|style|foreignObject|iframe|object|embed|use|image|animate|animateMotion|animateTransform|set)\b/i);
  if (forbiddenElements) findings.push(`${relativePath}: SVG contains an active or externally referenceable element`);
  if (/\son[a-z0-9_-]+\s*=/i.test(content)) findings.push(`${relativePath}: SVG contains an event handler attribute`);
  if (/\b(?:href|xlink:href)\s*=/i.test(content)) findings.push(`${relativePath}: SVG contains a link or external reference`);
  if (/@import|\burl\s*\(|javascript:|data:\s*text\/html/i.test(content)) findings.push(`${relativePath}: SVG contains an active URL or stylesheet expression`);
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(content)) findings.push(`${relativePath}: SVG contains a document type, entity, or stylesheet instruction`);
  if (/(?:^|\/)assets\/community\/telegram-[a-z-]+\.svg$/.test(relativePath)) {
    const qrOnlySvg = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 (\d+) \1" shape-rendering="crispEdges" role="img" aria-label="Telegram QR code"><rect width="\1" height="\1" fill="#fff"\/><path d="(?:M\d+ \d+h1v1h-1z)+" fill="#050806"\/><\/svg>$/;
    if (!qrOnlySvg.test(content.trim())) findings.push(`${relativePath}: community QR SVG is outside the strict rect/path-only format`);
  }
}

function pngMetadata(buffer) {
  const values = [];
  if (buffer.length < 8 || buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return values;
  let offset = 8;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    const start = offset + 8;
    const end = start + length;
    if (end + 4 > buffer.length) break;
    const data = buffer.subarray(start, end);
    try {
      if (type === "tEXt" || type === "iTXt") values.push(data.toString("utf8"));
      if (type === "zTXt") {
        const separator = data.indexOf(0);
        if (separator >= 0 && data[separator + 1] === 0) {
          values.push(`${data.subarray(0, separator).toString("utf8")} ${inflateSync(data.subarray(separator + 2), { maxOutputLength: 1_048_576 }).toString("utf8")}`);
        }
      }
    } catch {
      values.push("[invalid compressed PNG metadata]");
    }
    offset = end + 4;
    if (type === "IEND") break;
  }
  return values;
}

async function scanFile(root, target, findings) {
  const relativePath = normalizedRelative(root, target);
  if (target.endsWith(".map")) findings.push(`${relativePath}: source map is not allowed`);
  if (/\.(?:pem|key|p12|pfx|jks)$/i.test(target)) findings.push(`${relativePath}: credential file type is not allowed`);

  const buffer = await readFile(target);
  const extension = path.extname(target).toLowerCase();
  if (textExtensions.has(path.extname(target).toLowerCase()) || path.basename(target).startsWith(".env")) {
    const content = buffer.toString("utf8");
    scanText(relativePath, content, findings);
    if (extension === ".svg") scanSvg(relativePath, content, findings);
  }
  if (extension === ".png") {
    for (const metadata of pngMetadata(buffer)) scanText(`${relativePath} [PNG metadata]`, metadata, findings);
  }
  const binaryAscii = buffer.toString("latin1");
  for (const fragment of forbiddenFragments) {
    if (binaryAscii.includes(fragment)) findings.push(`${relativePath}: binary contains private token ${fragment}`);
  }
}

async function walk(root, target, findings, visitor) {
  if (target !== root && ignoredDirectories.has(path.basename(target))) return;
  const stats = await lstat(target);
  if (stats.isSymbolicLink()) {
    findings.push(`${normalizedRelative(root, target)}: symbolic links are not allowed`);
    return;
  }
  if (stats.isDirectory()) {
    const entries = await readdir(target, { withFileTypes: true });
    for (const entry of entries) await walk(root, path.join(target, entry.name), findings, visitor);
    return;
  }
  if (!stats.isFile()) return;
  await visitor(root, target, findings);
  await scanFile(root, target, findings);
}

export async function scanPaths(entries, visitor = async () => {}) {
  const findings = [];
  for (const entry of entries) {
    const target = path.resolve(entry);
    await walk(target, target, findings, visitor);
  }
  return findings;
}

export function printFindings(title, findings) {
  if (!findings.length) return;
  console.error(title);
  for (const finding of findings) console.error(`- ${finding}`);
}
