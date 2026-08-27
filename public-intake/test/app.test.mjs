import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import {
  MAX_BODY_BYTES,
  createPublicIntakeHandler,
  validateApplication,
} from "../app.mjs";

const validApplication = {
  fullName: "Public Test Applicant",
  uid: "123456789",
  email: "public-test@example.com",
  market: "菲律宾",
  latamCountry: "",
  city: "Manila",
  language: "English / Filipino",
  contactMethod: "Telegram",
  contact: "public_test_contact",
  accountType: "我是普通用户",
  communitySize: "1–100人",
  monthlyInvites: "1–10人",
  introduction: "Public intake automated test",
  methods: ["线上社群"],
  channels: ["Telegram"],
  referralPreference: "我已了解并可接受",
  referralAcknowledged: true,
  privacyConsent: true,
  ruleConsent: true,
};

async function request(handler, { method = "GET", path = "/", host = "public.example.com", headers = {}, body = "" } = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries({ Host: host, ...headers }).map(([key, value]) => [key.toLowerCase(), value]),
  );
  const incoming = Readable.from(body ? [Buffer.from(body)] : []);
  incoming.method = method;
  incoming.url = path;
  incoming.headers = normalizedHeaders;
  incoming.socket = { remoteAddress: "127.0.0.1" };
  const result = { status: 0, headers: {}, body: "" };
  const response = {
    writeHead(status, responseHeaders) {
      result.status = status;
      result.headers = Object.fromEntries(Object.entries(responseHeaders).map(([key, value]) => [key.toLowerCase(), value]));
    },
    end(responseBody = "") {
      result.body = Buffer.isBuffer(responseBody) ? responseBody.toString("utf8") : String(responseBody);
    },
  };
  await handler(incoming, response);
  return result;
}

function createService(overrides = {}) {
  const inserted = [];
  let healthChecks = 0;
  const handler = createPublicIntakeHandler({
    expectedHost: "public.example.com",
    insertApplication: async (application) => inserted.push(application),
    healthCheck: async () => { healthChecks += 1; },
    resolveGeo: async (ip) => ({
      ip, countryCode: "PH", countryName: "Philippines", region: "", city: "",
      source: "test", expected: "PH", status: "match", checkedAt: new Date(0),
    }),
    createId: () => "BX-AP-TEST-NEVER-RETURNED",
    ...overrides,
  });
  return {
    handler,
    inserted,
    healthChecks: () => healthChecks,
  };
}

test("validation rejects non-objects, unknown fields and oversized or invalid values", () => {
  assert.throws(() => validateApplication([]), /JSON object/);
  assert.throws(() => validateApplication({ ...validApplication, unexpected: true }), /missing or unknown/);
  assert.throws(() => validateApplication({ ...validApplication, fullName: "x".repeat(121) }), /fullName/);
  assert.throws(() => validateApplication({ ...validApplication, fullName: "line one\nline two" }), /fullName/);
  assert.throws(() => validateApplication({ ...validApplication, city: "Manila\tMetro" }), /city/);
  assert.throws(() => validateApplication({ ...validApplication, fullName: "safe\u202Eunsafe" }), /fullName/);
  assert.throws(() => validateApplication({ ...validApplication, privacyConsent: "true" }), /privacyConsent/);
  assert.throws(() => validateApplication({ ...validApplication, methods: ["线上社群", "unknown"] }), /methods/);
  assert.throws(() => validateApplication({ ...validApplication, market: "印度", latamCountry: "Brazil" }), /latamCountry/);
  assert.throws(() => validateApplication({ ...validApplication, market: "拉丁美洲", latamCountry: "Bolivia" }), /supported countries/);
  assert.equal(validateApplication({ ...validApplication, introduction: "line one\r\nline two" }).introduction, "line one\nline two");
  assert.equal(validateApplication(validApplication).email, "public-test@example.com");
});

test("HTTP surface is exact, host-bound and returns no application data", async () => {
  const service = createService();

  const health = await request(service.handler, { path: "/healthz", host: "127.0.0.1" });
  assert.equal(health.status, 200);
  assert.equal(health.body, "ok\n");
  assert.equal(service.healthChecks(), 1);

  for (const method of ["GET", "OPTIONS", "PUT", "DELETE"]) {
    const response = await request(service.handler, { method, path: "/applications" });
    assert.equal(response.status, 405);
    assert.equal(response.headers.allow, "POST");
  }
  assert.equal((await request(service.handler, { path: "/applications?query=1" })).status, 404);
  assert.equal((await request(service.handler, { path: `/${"ad"}min` })).status, 404);

  const jsonBody = JSON.stringify(validApplication);
  const wrongHost = await request(service.handler, {
    method: "POST", path: "/applications", host: "attacker.example", headers: { "Content-Type": "application/json" }, body: jsonBody,
  });
  assert.equal(wrongHost.status, 421);
  const wrongType = await request(service.handler, {
    method: "POST", path: "/applications", headers: { "Content-Type": "application/json; charset=utf-8" }, body: jsonBody,
  });
  assert.equal(wrongType.status, 415);

  const accepted = await request(service.handler, {
    method: "POST", path: "/applications", headers: { "Content-Type": "application/json", "X-Real-IP": "203.0.113.8" }, body: jsonBody,
  });
  assert.equal(accepted.status, 201);
  assert.deepEqual(JSON.parse(accepted.body), { accepted: true });
  assert.doesNotMatch(accepted.body, /123456789|BX-AP/);
  assert.equal(service.inserted.length, 1);
  assert.equal(service.inserted[0].geo.ip, "203.0.113.8");
});

test("body limit and per-IP application limit are enforced", async () => {
  const service = createService();

  const oversized = await request(service.handler, {
    method: "POST",
    path: "/applications",
    headers: { "Content-Type": "application/json" },
    body: "x".repeat(MAX_BODY_BYTES + 1),
  });
  assert.equal(oversized.status, 413);

  const body = JSON.stringify(validApplication);
  for (let index = 0; index < 5; index += 1) {
    const response = await request(service.handler, {
      method: "POST", path: "/applications", headers: { "Content-Type": "application/json", "X-Real-IP": "198.51.100.9" }, body,
    });
    assert.equal(response.status, 201);
  }
  const limited = await request(service.handler, {
    method: "POST", path: "/applications", headers: { "Content-Type": "application/json", "X-Real-IP": "198.51.100.9" }, body,
  });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers["retry-after"]) > 0);
});
