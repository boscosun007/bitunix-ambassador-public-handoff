import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const source = (path) => readFile(new URL(path, root), "utf8");

function declaredStringArray(text, declaration) {
  const match = text.match(new RegExp(`const ${declaration} = (?:new Set\\()?\\[([\\s\\S]*?)\\]\\)?;`));
  assert.ok(match, `missing ${declaration} declaration`);
  return [...match[1].matchAll(/"([^"]*)"/g)].map((entry) => entry[1]);
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right, "en"));
}

function assertSameMembers(actual, expected, label) {
  assert.deepEqual(sorted(actual), sorted(expected), label);
}

function applicationTypeFields(text) {
  const match = text.match(/export type ApplicationSubmission = \{([\s\S]*?)\n\};/);
  assert.ok(match, "missing ApplicationSubmission type");
  return [...match[1].matchAll(/^\s*([A-Za-z][A-Za-z0-9]*):/gm)].map((entry) => entry[1]);
}

function insertStatementParts(text) {
  const functionMatch = text.match(/async function insertApplication\([\s\S]*?\n\}\n\nconst handler/);
  assert.ok(functionMatch, "missing insertApplication implementation");
  const implementation = functionMatch[0];
  const sqlMatch = implementation.match(/INSERT INTO public\.ambassador_applications \(([\s\S]*?)\) VALUES \(([\s\S]*?)\)`/);
  assert.ok(sqlMatch, "missing ambassador_applications INSERT statement");
  const argumentMatch = implementation.match(/\[\s*(id,\s*input\.fullName[\s\S]*?geo\.checkedAt),?\s*\],\s*\n\s*\);/);
  assert.ok(argumentMatch, "missing INSERT argument array");
  return {
    columns: sqlMatch[1].split(",").map((value) => value.trim()).filter(Boolean),
    placeholders: [...sqlMatch[2].matchAll(/\$(\d+)/g)].map((entry) => Number(entry[1])),
    arguments: argumentMatch[1].split(",").map((value) => value.trim()).filter(Boolean),
  };
}

function grantedInsertColumns(text) {
  const match = text.match(
    /GRANT INSERT \(([\s\S]*?)\) ON TABLE public\.ambassador_applications TO bitunix_ambassador_public;/,
  );
  assert.ok(match, "missing public intake column-level INSERT grant");
  return match[1].split(",").map((value) => value.trim()).filter(Boolean);
}

function activeNginx(text) {
  return text.split("\n").filter((line) => !/^\s*#/.test(line)).join("\n");
}

test("official-site browser submission stays same-origin and sends no browser credentials", async () => {
  const [runtime, runtimeWriter, runtimeExample, intake] = await Promise.all([
    source("lib/public-runtime.ts"),
    source("scripts/write-company-runtime-config.mjs"),
    source("handoff/company-runtime-config.example.js"),
    source("public-intake/app.mjs"),
  ]);

  assert.match(runtime, /fetch\(`\$\{apiBasePath\}\/applications`, \{/);
  assert.match(runtime, /method: "POST"/);
  assert.match(runtime, /credentials: "omit"/);
  assert.match(runtime, /redirect: "error"/);
  assert.match(runtime, /referrerPolicy: "same-origin"/);
  assert.match(runtime, /normalized\.startsWith\("\/"\)/);
  assert.match(runtime, /normalized\.startsWith\("\/\/"\)/);
  assert.match(runtime, /normalized\.includes\("\\\\"\)/);
  assert.doesNotMatch(runtime, /mode:\s*["']cors["']/i);
  assert.doesNotMatch(runtime, /https?:\/\/[^\s"'`]*ambassador-api/i);

  assert.match(runtimeWriter, /PUBLIC_API_BASE_PATH, "\/ambassador-api"/);
  assert.match(runtimeWriter, /Public runtime paths must be simple same-origin paths/);
  assert.match(runtimeWriter, /PUBLIC_API_BASE_PATH cannot be the site root/);
  assert.doesNotMatch(runtimeWriter, /PUBLIC_API_(?:ORIGIN|HOST|URL)/);
  assert.match(runtimeExample, /apiBasePath:\s*"\/ambassador-api"/);
  assert.doesNotMatch(runtimeExample, /https?:\/\//i);

  assert.doesNotMatch(intake, /Access-Control-Allow-(?:Origin|Credentials|Methods|Headers)/i);
  assert.doesNotMatch(intake, /\bcors\b/i);
});

test("published wire contract stays aligned with runtime fields, enums, limits and database grants", async () => {
  const [schemaText, intake, intakeServer, applicationModel, databaseGrant] = await Promise.all([
    source("handoff/application-submission.schema.json"),
    source("public-intake/app.mjs"),
    source("public-intake/server.mjs"),
    source("lib/ambassador-applications.ts"),
    source("database/public-intake-role.sql.example"),
  ]);
  const schema = JSON.parse(schemaText);
  const allowedFields = declaredStringArray(intake, "allowedFields");
  const schemaFields = Object.keys(schema.properties ?? {});

  assert.equal(schema.type, "object");
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, allowedFields, "schema required field order must remain canonical");
  assert.deepEqual(schemaFields, allowedFields, "schema property order must remain canonical");
  assertSameMembers(applicationTypeFields(applicationModel), allowedFields, "frontend type and intake fields differ");

  const enumContracts = {
    market: declaredStringArray(intake, "markets"),
    contactMethod: declaredStringArray(intake, "contactMethods"),
    accountType: declaredStringArray(intake, "accountTypes"),
    communitySize: declaredStringArray(intake, "communitySizes"),
    monthlyInvites: declaredStringArray(intake, "monthlyInviteRanges"),
    referralPreference: declaredStringArray(intake, "referralPreferences"),
  };
  for (const [field, values] of Object.entries(enumContracts)) {
    assert.deepEqual(schema.properties[field].enum, values, `${field} enum differs from runtime validation`);
  }

  const arrayContracts = {
    methods: declaredStringArray(intake, "allowedMethods"),
    channels: declaredStringArray(intake, "allowedChannels"),
  };
  for (const [field, values] of Object.entries(arrayContracts)) {
    const property = schema.properties[field];
    assert.equal(property.type, "array");
    assert.equal(property.minItems, 1);
    assert.equal(property.maxItems, values.length);
    assert.equal(property.uniqueItems, true);
    assert.deepEqual(property.items?.enum, values, `${field} choices differ from runtime validation`);
  }

  const maximumLengths = {
    fullName: 120,
    email: 254,
    latamCountry: 100,
    city: 100,
    language: 120,
    contact: 160,
    introduction: 300,
  };
  for (const [field, maximum] of Object.entries(maximumLengths)) {
    assert.equal(schema.properties[field].maxLength, maximum, `${field} maxLength differs from runtime validation`);
  }
  for (const field of ["fullName", "email", "city", "language", "contact"]) {
    assert.ok(schema.properties[field].minLength >= 1, `${field} must reject an empty value`);
  }
  assert.equal(schema.properties.uid.minLength, 9);
  assert.equal(schema.properties.uid.maxLength, 9);
  assert.equal(schema.properties.uid.pattern, "^[0-9]{9}$");
  assert.equal(schema.properties.email.format, "email");
  assert.equal(schema.properties.latamCountry.minLength, 0);
  assert.equal(schema.properties.introduction.minLength, 0);
  assert.equal(schema.properties.privacyConsent.const, true);
  assert.equal(schema.properties.ruleConsent.const, true);
  assert.equal(schema.properties.referralAcknowledged.type, "boolean");

  const [marketRule, accountRule] = schema.allOf ?? [];
  assert.equal(marketRule?.if?.properties?.market?.const, "拉丁美洲");
  assert.deepEqual(
    marketRule?.then?.properties?.latamCountry?.enum,
    declaredStringArray(intake, "latamCountries"),
  );
  assert.equal(marketRule?.else?.properties?.latamCountry?.const, "");
  assert.equal(accountRule?.if?.properties?.accountType?.const, "我是普通用户");
  assert.equal(accountRule?.then?.properties?.referralAcknowledged?.const, true);

  const expectedColumns = [
    "application_id", "full_name", "uid", "email", "market", "latam_country", "city", "language",
    "contact_method", "contact_account", "account_type", "community_size", "monthly_invites",
    "introduction", "methods", "channels", "referral_preference", "referral_acknowledged",
    "privacy_consent", "rule_consent", "submission_ip", "ip_country_code", "ip_country_name",
    "ip_region", "ip_city", "ip_geo_source", "expected_country_code", "country_match_status",
    "ip_geo_checked_at",
  ];
  const expectedArguments = [
    "id", "input.fullName", "input.uid", "input.email", "input.market", "input.latamCountry",
    "input.city", "input.language", "input.contactMethod", "input.contactAccount", "input.accountType",
    "input.communitySize", "input.monthlyInvites", "input.introduction", "input.methods",
    "input.channels", "input.referralPreference", "input.referralAcknowledged",
    "input.privacyConsent", "input.ruleConsent", "geo.ip", "geo.countryCode", "geo.countryName",
    "geo.region", "geo.city", "geo.source", "geo.expected", "geo.status", "geo.checkedAt",
  ];
  const declaredInsertColumns = declaredStringArray(intakeServer, "insertColumns");
  const insert = insertStatementParts(intakeServer);
  assert.deepEqual(declaredInsertColumns, expectedColumns);
  assert.deepEqual(insert.columns, expectedColumns);
  assert.deepEqual(grantedInsertColumns(databaseGrant), expectedColumns);
  assert.deepEqual(insert.arguments, expectedArguments);
  assert.deepEqual(insert.placeholders, expectedColumns.map((_, index) => index + 1));
});

test("company edge forwards only the exact POST over verified mTLS without retry or credentials", async () => {
  const edge = await source("handoff/company-edge-nginx.conf.example");
  const activeEdge = activeNginx(edge);

  assert.match(activeEdge, /"https:\/\/BITUNIX_PUBLIC_HOST_REPLACE_ME"\s+1;/);
  assert.match(activeEdge, /location = \/ambassador-api\/applications\s*\{/);
  assert.match(activeEdge, /\$request_uri != "\/ambassador-api\/applications"/);
  assert.match(activeEdge, /\$request_method != POST/);
  assert.match(activeEdge, /client_max_body_size\s+32k;/);
  assert.match(activeEdge, /proxy_request_buffering\s+on;/);
  assert.match(activeEdge, /proxy_pass\s+https:\/\/AMBASSADOR_ORIGIN_HOST_REPLACE_ME\/applications;/);
  assert.match(activeEdge, /proxy_ssl_server_name\s+on;/);
  assert.match(activeEdge, /proxy_ssl_name\s+AMBASSADOR_ORIGIN_HOST_REPLACE_ME;/);
  assert.match(activeEdge, /proxy_ssl_verify\s+on;/);
  assert.match(activeEdge, /proxy_ssl_trusted_certificate\s+\/etc\/nginx\/ambassador-mtls\/[^;]+\.pem;/);
  assert.match(activeEdge, /proxy_ssl_certificate\s+\/etc\/nginx\/ambassador-mtls\/[^;]+\.pem;/);
  assert.match(activeEdge, /proxy_ssl_certificate_key\s+\/etc\/nginx\/ambassador-mtls\/[^;]+\.pem;/);
  assert.doesNotMatch(activeEdge, /proxy_ssl_verify\s+off;/);
  assert.match(activeEdge, /proxy_next_upstream\s+off;/);
  assert.match(activeEdge, /proxy_set_header\s+X-Ambassador-Client-IP\s+\$remote_addr;/);
  assert.doesNotMatch(activeEdge, /\$proxy_add_x_forwarded_for/);
  const edgeLogFormat = activeEdge.match(/log_format ambassador_company_edge_minimal[\s\S]*?;/)?.[0] ?? "";
  assert.match(edgeLogFormat, /\$request_method/);
  assert.doesNotMatch(edgeLogFormat, /\$request(?:_uri)?\b|\$uri\b|\$remote_addr\b|\$http_/);
  assert.match(activeEdge, /access_log\s+\/var\/log\/nginx\/ambassador-company-edge-access\.log\s+ambassador_company_edge_minimal;/);
  for (const header of ["Authorization", "Cookie", "Proxy-Authorization"]) {
    assert.match(activeEdge, new RegExp(`proxy_set_header\\s+${header}\\s+"";`));
  }
  assert.match(activeEdge, /proxy_hide_header\s+Set-Cookie;/);
  assert.match(activeEdge, /location = \/ambassador-api\s*\{\s*return 404;\s*\}/);
  assert.match(activeEdge, /location \^~ \/ambassador-api\/\s*\{\s*return 404;\s*\}/);
  assert.doesNotMatch(activeEdge, /Access-Control-Allow-(?:Origin|Credentials|Methods|Headers)/i);
  assert.doesNotMatch(activeEdge, /\b5432\b|postgres(?:ql)?:\/\//i);
});

test("origin enforces company mTLS, documents optional CIDR and reaches only loopback intake", async () => {
  const origin = await source("handoff/intake-origin-nginx.conf.example");
  const activeOrigin = activeNginx(origin);

  assert.match(activeOrigin, /listen\s+443\s+ssl(?:\s+http2)?;/);
  assert.match(activeOrigin, /server_name\s+AMBASSADOR_ORIGIN_HOST_REPLACE_ME;/);
  assert.match(activeOrigin, /ssl_client_certificate\s+\/etc\/nginx\/ambassador-mtls\/[^;]+\.pem;/);
  assert.match(activeOrigin, /ssl_verify_client\s+on;/);
  assert.doesNotMatch(activeOrigin, /ssl_verify_client\s+optional/);
  assert.doesNotMatch(activeOrigin, /^\s*allow\s+/m);
  assert.doesNotMatch(activeOrigin, /^\s*deny\s+all;/m);
  assert.match(origin, /^\s*# allow\s+COMPANY_EGRESS_CIDR_REPLACE_ME;/m);
  assert.match(origin, /^\s*# deny\s+all;/m);
  assert.match(activeOrigin, /location = \/applications\s*\{/);
  assert.match(activeOrigin, /\$request_uri != "\/applications"/);
  assert.match(activeOrigin, /\$request_method != POST/);
  assert.match(activeOrigin, /client_max_body_size\s+32k;/);
  assert.match(activeOrigin, /proxy_request_buffering\s+on;/);
  assert.match(activeOrigin, /proxy_pass\s+http:\/\/127\.0\.0\.1:3010\/applications;/);
  assert.match(activeOrigin, /proxy_next_upstream\s+off;/);
  assert.match(activeOrigin, /proxy_set_header\s+X-Real-IP\s+\$http_x_ambassador_client_ip;/);
  assert.match(activeOrigin, /proxy_set_header\s+X-Ambassador-Client-IP\s+"";/);
  assert.match(activeOrigin, /proxy_set_header\s+X-Forwarded-For\s+"";/);
  assert.doesNotMatch(activeOrigin, /\$proxy_add_x_forwarded_for|real_ip_header/);
  for (const header of ["Authorization", "Cookie", "Proxy-Authorization"]) {
    assert.match(activeOrigin, new RegExp(`proxy_set_header\\s+${header}\\s+"";`));
  }
  assert.match(activeOrigin, /proxy_hide_header\s+Set-Cookie;/);
  assert.match(activeOrigin, /location \/\s*\{\s*return 404;\s*\}/);
  assert.doesNotMatch(activeOrigin, /Access-Control-Allow-(?:Origin|Credentials|Methods|Headers)/i);
  assert.doesNotMatch(activeOrigin, /\b5432\b|postgres(?:ql)?:\/\//i);
});
