import type { ApplicationSubmission } from "./ambassador-applications";

type PublicRuntimeConfig = {
  apiBasePath?: string;
  publicBasePath?: string;
};

declare global {
  interface Window {
    __BITUNIX_AMBASSADOR_CONFIG__?: PublicRuntimeConfig;
  }
}

function sameOriginPath(value: unknown, fallback: string) {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim();
  if (!normalized.startsWith("/") || normalized.startsWith("//") || normalized.includes("\\")) return fallback;
  return normalized.replace(/\/+$/, "") || "/";
}

function runtimeConfig() {
  if (typeof window === "undefined") {
    return { apiBasePath: "/ambassador-api", publicBasePath: "/" };
  }

  return {
    apiBasePath: sameOriginPath(window.__BITUNIX_AMBASSADOR_CONFIG__?.apiBasePath, "/ambassador-api"),
    publicBasePath: `${sameOriginPath(window.__BITUNIX_AMBASSADOR_CONFIG__?.publicBasePath, "/").replace(/\/+$/, "")}/`,
  };
}

export function publicAssetUrl(path: string) {
  const normalizedPath = `/${path.replace(/^\/+/, "")}`;
  const { publicBasePath } = runtimeConfig();
  return publicBasePath === "/" ? normalizedPath : `${publicBasePath.replace(/\/+$/, "")}${normalizedPath}`;
}

export function submitPublicApplication(application: ApplicationSubmission) {
  const { apiBasePath } = runtimeConfig();
  return fetch(`${apiBasePath}/applications`, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "same-origin",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(application),
  });
}
