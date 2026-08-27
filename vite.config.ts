import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const projectRoot = fileURLToPath(new URL("./", import.meta.url));

function normalizeSiteBasePath(value: string | undefined) {
  const candidate = value || "/activity/ambassador/";
  if (!/^\/(?:[A-Za-z0-9._~-]+\/)*[A-Za-z0-9._~-]*$/.test(candidate)
    || candidate.split("/").some((segment) => segment === "." || segment === "..")) {
    throw new Error("PUBLIC_SITE_BASE_PATH must be a simple same-origin path.");
  }
  return `${candidate.replace(/\/+$/, "")}/`;
}

const publicSiteBasePath = normalizeSiteBasePath(process.env.PUBLIC_SITE_BASE_PATH);

export default defineConfig({
  root: fileURLToPath(new URL("./company-landing/", import.meta.url)),
  publicDir: fileURLToPath(new URL("./public/", import.meta.url)),
  base: publicSiteBasePath,
  plugins: [react()],
  build: {
    outDir: fileURLToPath(new URL("./dist/", import.meta.url)),
    emptyOutDir: true,
    // The company handoff is a production artifact. Do not expose application
    // source code through browser-downloadable source maps.
    sourcemap: false,
  },
  resolve: {
    alias: {
      "@": projectRoot,
    },
  },
});
