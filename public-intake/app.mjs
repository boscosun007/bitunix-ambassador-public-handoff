import { randomBytes } from "node:crypto";
import { isIP } from "node:net";

export const MAX_BODY_BYTES = 32 * 1024;
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const RATE_LIMIT_MAX = 5;

const allowedFields = new Set([
  "fullName", "uid", "email", "market", "latamCountry", "city", "language",
  "contactMethod", "contact", "accountType", "communitySize", "monthlyInvites",
  "introduction", "methods", "channels", "referralPreference",
  "referralAcknowledged", "privacyConsent", "ruleConsent",
]);
const markets = new Set(["拉丁美洲", "菲律宾", "泰国", "印度"]);
const contactMethods = new Set(["Telegram", "WhatsApp", "LINE", "Facebook"]);
const accountTypes = new Set(["我是 KOL / Bitunix 合作伙伴", "我是普通用户"]);
const communitySizes = new Set(["尚未建立", "1–100人", "101–500人", "501–2,000人", "2,000人以上"]);
const monthlyInviteRanges = new Set(["1–10人", "11–30人", "31–100人", "100人以上"]);
const referralPreferences = new Set(["我已了解并可接受", "开通前请先联系我"]);
const latamCountries = new Set(["Argentina", "Brazil", "Chile", "Colombia", "Ecuador", "Mexico", "Paraguay", "Peru", "Uruguay"]);
const allowedMethods = new Set(["线上社群", "一对一邀请", "内容分享", "Zoom分享会", "线下活动意向"]);
const allowedChannels = new Set(["Telegram", "WhatsApp", "LINE", "Facebook", "TikTok", "YouTube", "X", "本地社群"]);
const marketCountryCodes = { 菲律宾: "PH", 泰国: "TH", 印度: "IN" };
const latinAmericaCountryCodes = {
  argentina: "AR", brazil: "BR", chile: "CL", colombia: "CO",
  ecuador: "EC", mexico: "MX", paraguay: "PY", peru: "PE", uruguay: "UY",
};
const bidirectionalControlCharacters = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

function containsControlCharacters(value, allowLineFeed = false) {
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (codePoint === 127 || (codePoint < 32 && !(allowLineFeed && codePoint === 10))) return true;
  }
  return false;
}

export class HttpError extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.headers = headers;
  }
}

function json(response, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "X-Frame-Options": "DENY",
    ...headers,
  });
  response.end(body);
}

function normalizedString(body, field, maximum, { required = true, lowercase = false, multiline = false } = {}) {
  const raw = body[field];
  if (typeof raw !== "string") throw new HttpError(400, `Invalid ${field}.`);
  const lineNormalized = multiline ? raw.replace(/\r\n?/g, "\n") : raw;
  if (lineNormalized.length > maximum || containsControlCharacters(lineNormalized, multiline) || bidirectionalControlCharacters.test(lineNormalized)) {
    throw new HttpError(400, `Invalid ${field}.`);
  }
  const normalized = lineNormalized.trim();
  if (required && !normalized) throw new HttpError(400, `Invalid ${field}.`);
  return lowercase ? normalized.toLowerCase() : normalized;
}

function strictChoice(body, field, choices) {
  const selected = normalizedString(body, field, 80);
  if (!choices.has(selected)) throw new HttpError(400, `Invalid ${field}.`);
  return selected;
}

function strictArray(body, field, choices, maximum) {
  const raw = body[field];
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > maximum) throw new HttpError(400, `Invalid ${field}.`);
  const values = raw.map((item) => {
    if (typeof item !== "string" || item.length > 80 || !choices.has(item)) throw new HttpError(400, `Invalid ${field}.`);
    return item;
  });
  if (new Set(values).size !== values.length) throw new HttpError(400, `Invalid ${field}.`);
  return values;
}

function strictBoolean(body, field) {
  if (typeof body[field] !== "boolean") throw new HttpError(400, `Invalid ${field}.`);
  return body[field];
}

export function validateApplication(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.getPrototypeOf(body) !== Object.prototype) {
    throw new HttpError(400, "The request body must be a JSON object.");
  }
  const keys = Object.keys(body);
  if (keys.length !== allowedFields.size || keys.some((key) => !allowedFields.has(key))) {
    throw new HttpError(400, "The request contains missing or unknown fields.");
  }

  const input = {
    fullName: normalizedString(body, "fullName", 120),
    uid: normalizedString(body, "uid", 9),
    email: normalizedString(body, "email", 254, { lowercase: true }),
    market: strictChoice(body, "market", markets),
    latamCountry: normalizedString(body, "latamCountry", 100, { required: false }),
    city: normalizedString(body, "city", 100),
    language: normalizedString(body, "language", 120),
    contactMethod: strictChoice(body, "contactMethod", contactMethods),
    contactAccount: normalizedString(body, "contact", 160),
    accountType: strictChoice(body, "accountType", accountTypes),
    communitySize: strictChoice(body, "communitySize", communitySizes),
    monthlyInvites: strictChoice(body, "monthlyInvites", monthlyInviteRanges),
    introduction: normalizedString(body, "introduction", 300, { required: false, multiline: true }),
    methods: strictArray(body, "methods", allowedMethods, allowedMethods.size),
    channels: strictArray(body, "channels", allowedChannels, allowedChannels.size),
    referralPreference: strictChoice(body, "referralPreference", referralPreferences),
    referralAcknowledged: strictBoolean(body, "referralAcknowledged"),
    privacyConsent: strictBoolean(body, "privacyConsent"),
    ruleConsent: strictBoolean(body, "ruleConsent"),
  };

  if (!/^\d{9}$/.test(input.uid) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    throw new HttpError(400, "Please provide a 9-digit UID and a valid email.");
  }
  if (input.market === "拉丁美洲" && !input.latamCountry) {
    throw new HttpError(400, "Please provide your country.");
  }
  if (input.market === "拉丁美洲" && !latamCountries.has(input.latamCountry)) {
    throw new HttpError(400, "Please select one of the supported countries.");
  }
  if (input.market !== "拉丁美洲" && input.latamCountry) {
    throw new HttpError(400, "latamCountry is only valid for the Latin America market.");
  }
  if (input.accountType === "我是普通用户" && !input.referralAcknowledged) {
    throw new HttpError(400, "The referral acknowledgement is required.");
  }
  if (!input.privacyConsent || !input.ruleConsent) {
    throw new HttpError(400, "The required acknowledgements must be accepted.");
  }
  return input;
}

function normalizedCountryName(input) {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function expectedCountryCode(market, latamCountry) {
  return market === "拉丁美洲"
    ? (latinAmericaCountryCodes[normalizedCountryName(latamCountry)] || "")
    : (marketCountryCodes[market] || "");
}

function isReservedIp(ip) {
  if (!ip || ip === "::1" || ip === "0.0.0.0") return true;
  if (ip.includes(":")) return /^(fc|fd|fe8|fe9|fea|feb)/i.test(ip);
  const octets = ip.split(".").map(Number);
  return octets[0] === 10 || octets[0] === 127 || octets[0] === 0
    || (octets[0] === 169 && octets[1] === 254)
    || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
    || (octets[0] === 192 && octets[1] === 168);
}

export function createGeoResolver(endpointTemplate = "") {
  return async (ip, market, latamCountry) => {
    const expected = expectedCountryCode(market, latamCountry);
    const unavailable = {
      ip, countryCode: "", countryName: "", region: "", city: "",
      source: ip ? "request-header" : "unavailable", expected, status: "unavailable", checkedAt: null,
    };
    if (isReservedIp(ip) || !endpointTemplate) return unavailable;

    let endpoint;
    try {
      endpoint = new URL(endpointTemplate.replace("{ip}", encodeURIComponent(ip)));
      if (endpoint.protocol !== "https:") return unavailable;
    } catch {
      return unavailable;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    try {
      const response = await fetch(endpoint, {
        headers: { accept: "application/json", "user-agent": "Bitunix-Ambassador-Public/1.0" },
        redirect: "error",
        signal: controller.signal,
      });
      if (!response.ok) return unavailable;
      const result = await response.json();
      if (!result || typeof result !== "object" || result.success === false) return unavailable;
      const countryCode = typeof result.country_code === "string" ? result.country_code.trim().slice(0, 2).toUpperCase() : "";
      const clean = (value, maximum) => typeof value === "string"
        && !containsControlCharacters(value) && !bidirectionalControlCharacters.test(value)
        ? value.trim().slice(0, maximum)
        : "";
      return {
        ip, countryCode, countryName: clean(result.country, 120), region: clean(result.region, 160),
        city: clean(result.city, 160), source: endpoint.hostname.slice(0, 40), expected,
        status: !expected ? "review" : countryCode === expected ? "match" : countryCode ? "mismatch" : "unavailable",
        checkedAt: new Date(),
      };
    } catch {
      return unavailable;
    } finally {
      clearTimeout(timeout);
    }
  };
}

async function readJson(request) {
  const contentLength = request.headers["content-length"];
  if (contentLength !== undefined && (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_BODY_BYTES)) {
    throw new HttpError(Number(contentLength) > MAX_BODY_BYTES ? 413 : 400, "Invalid Content-Length.");
  }
  if (request.headers["content-encoding"] && request.headers["content-encoding"] !== "identity") {
    throw new HttpError(415, "Content-Encoding is not supported.");
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "Payload too large.");
    chunks.push(chunk);
  }
  if (size === 0) throw new HttpError(400, "A JSON body is required.");
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid JSON.");
  }
}

function normalizedIp(raw) {
  if (typeof raw !== "string") return "";
  const candidate = raw.trim().replace(/^::ffff:/i, "").replace(/^\[|\]$/g, "");
  return isIP(candidate) ? candidate : "";
}

function clientIp(request) {
  const peer = normalizedIp(request.socket.remoteAddress);
  const trustedLoopback = peer === "127.0.0.1" || peer === "::1";
  if (trustedLoopback) return normalizedIp(request.headers["x-real-ip"]) || peer;
  return peer;
}

function requestHost(request) {
  const raw = request.headers.host;
  if (typeof raw !== "string") return "";
  try {
    return new URL(`http://${raw}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function createApplicationId() {
  return `BX-AP-${randomBytes(12).toString("hex").toUpperCase()}`;
}

export function createPublicIntakeHandler({
  expectedHost,
  insertApplication,
  healthCheck,
  resolveGeo = createGeoResolver(),
  now = () => Date.now(),
  createId = createApplicationId,
}) {
  if (typeof expectedHost !== "string" || !expectedHost.trim() || expectedHost.includes(":")) {
    throw new Error("expectedHost must be a hostname without a port.");
  }
  if (typeof insertApplication !== "function" || typeof healthCheck !== "function") {
    throw new Error("insertApplication and healthCheck are required.");
  }
  const canonicalHost = expectedHost.trim().toLowerCase();
  const rateLimits = new Map();

  function enforceRateLimit(ip) {
    const timestamp = now();
    const current = rateLimits.get(ip);
    if (!current || current.resetAt <= timestamp) {
      if (!current && rateLimits.size >= 10_000) {
        for (const [key, entry] of rateLimits) {
          if (entry.resetAt <= timestamp) rateLimits.delete(key);
        }
        if (rateLimits.size >= 10_000) rateLimits.delete(rateLimits.keys().next().value);
      }
      rateLimits.set(ip, { count: 1, resetAt: timestamp + RATE_LIMIT_WINDOW_MS });
      return;
    }
    current.count += 1;
    if (current.count > RATE_LIMIT_MAX) {
      throw new HttpError(429, "Too many applications. Please try again later.", {
        "Retry-After": String(Math.max(1, Math.ceil((current.resetAt - timestamp) / 1000))),
      });
    }
  }

  return async function publicIntakeHandler(request, response) {
    try {
      const path = request.url || "";
      if (path === "/healthz" && request.method === "GET") {
        await healthCheck();
        response.writeHead(200, {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Length": 3,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        return response.end("ok\n");
      }
      if (path === "/healthz") {
        return json(response, 405, { error: "Method not allowed." }, { Allow: "GET" });
      }
      if (path !== "/applications") return json(response, 404, { error: "Not found." });
      if (request.method !== "POST") {
        return json(response, 405, { error: "Method not allowed." }, { Allow: "POST" });
      }
      if (requestHost(request) !== canonicalHost) {
        throw new HttpError(421, "Misdirected request.");
      }
      if (String(request.headers["content-type"] || "").trim().toLowerCase() !== "application/json") {
        throw new HttpError(415, "Content-Type must be application/json.");
      }

      const ip = clientIp(request);
      enforceRateLimit(ip || "unknown");
      const input = validateApplication(await readJson(request));
      const geo = await resolveGeo(ip, input.market, input.latamCountry);
      await insertApplication({ id: createId(), input, geo });
      return json(response, 201, { accepted: true });
    } catch (cause) {
      const status = cause instanceof HttpError ? cause.status : 500;
      const headers = cause instanceof HttpError ? cause.headers : {};
      return json(response, status, {
        error: status >= 500 ? "Application service is temporarily unavailable." : cause.message,
      }, headers);
    }
  };
}
