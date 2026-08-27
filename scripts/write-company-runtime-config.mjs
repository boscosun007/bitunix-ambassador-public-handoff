import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const outputDirectory = resolve(process.cwd(), "dist");

function normalizeSameOriginPath(value, fallback, { allowRoot = true, trailingSlash = false } = {}) {
  const candidate = value || fallback;
  if (!/^\/(?:[A-Za-z0-9._~-]+\/)*[A-Za-z0-9._~-]*$/.test(candidate)
    || candidate.split("/").some((segment) => segment === "." || segment === "..")) {
    throw new Error("Public runtime paths must be simple same-origin paths.");
  }
  const withoutTrailingSlash = candidate.replace(/\/+$/, "");
  if (!allowRoot && !withoutTrailingSlash) throw new Error("PUBLIC_API_BASE_PATH cannot be the site root.");
  return trailingSlash ? `${withoutTrailingSlash}/` : withoutTrailingSlash;
}

const apiBasePath = normalizeSameOriginPath(process.env.PUBLIC_API_BASE_PATH, "/ambassador-api", { allowRoot: false });
const publicBasePath = normalizeSameOriginPath(process.env.PUBLIC_SITE_BASE_PATH, "/activity/ambassador/", { trailingSlash: true });
const releaseId = process.env.RELEASE_ID?.trim() || "local-build";

const runtimeConfig = {
  apiBasePath,
  publicBasePath,
};

await mkdir(outputDirectory, { recursive: true });
await writeFile(
  resolve(outputDirectory, "ambassador-runtime-config.js"),
  `window.__BITUNIX_AMBASSADOR_CONFIG__ = ${JSON.stringify(runtimeConfig, null, 2)};\n`,
  "utf8",
);
await writeFile(resolve(outputDirectory, "release-id.txt"), `${releaseId}\n`, "utf8");

console.log(`[public landing] API path: ${runtimeConfig.apiBasePath}`);
console.log(`[public landing] site path: ${runtimeConfig.publicBasePath}`);
console.log(`[public landing] release: ${releaseId}`);
