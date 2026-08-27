import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const source = (path) => readFile(new URL(path, root), "utf8");

test("public build uses only the dedicated campaign path and same-origin write endpoint", async () => {
  const [html, runtime, page, client] = await Promise.all([
    source("dist/index.html"),
    source("dist/ambassador-runtime-config.js"),
    source("app/page.tsx"),
    source("lib/public-runtime.ts"),
  ]);

  assert.match(html, /\/activity\/ambassador\/ambassador-runtime-config\.js/);
  assert.match(html, /\/activity\/ambassador\/assets\/index-[^"']+\.js/);
  assert.match(runtime, /"apiBasePath": "\/ambassador-api"/);
  assert.match(runtime, /"publicBasePath": "\/activity\/ambassador\/"/);
  assert.doesNotMatch(runtime, /[Pp]ortal|[Ll]ogin|[Ss]tatus/);
  assert.match(page, /submitPublicApplication\(data\)/);
  assert.match(page, /result\.accepted !== true/);
  assert.doesNotMatch(page, /applicationId|bitunix-ambassador-application|platformPageUrl/);
  assert.match(client, /credentials: "omit"/);
  assert.match(client, /redirect: "error"/);
});

test("built JavaScript excludes standalone login, status lookup and private account UI", async () => {
  const assetsDirectory = new URL("../dist/assets/", import.meta.url);
  const names = await readdir(assetsDirectory);
  const browserText = (
    await Promise.all(names
      .filter((name) => name.endsWith(".js") || name.endsWith(".css"))
      .map((name) => readFile(new URL(name, assetsDirectory), "utf8")))
  ).join("\n");

  assert.doesNotMatch(browserText, /landing-login|type=["']password["']/);
  assert.doesNotMatch(browserText, /applicationId|bitunix-ambassador-application/);
  assert.doesNotMatch(browserText, /ambassador-auth|partner-connection|partner-performance/);
  for (const token of [
    ["header", "-account-link"].join(""),
    ["header", "-progress-link"].join(""),
    ["ambassador", "PortalOrigin"].join(""),
    ["data-portal", "-available"].join(""),
  ]) assert.equal(browserText.includes(token), false, `browser bundle contains ${token}`);
  assert.match(browserText, /Community · Status/);
  assert.match(browserText, /does not provide sign-in or personal status lookup/);
  assert.match(browserText, /Apply now/);
  assert.equal(browserText.includes(["Open an ambassador", " account"].join("")), false);
});

test("runtime surface contains no account portal or external status configuration", async () => {
  const [page, client, writer, fallbackRuntime] = await Promise.all([
    source("app/page.tsx"),
    source("lib/public-runtime.ts"),
    source("scripts/write-company-runtime-config.mjs"),
    source("public/ambassador-runtime-config.js"),
  ]);

  for (const token of [
    ["Portal", "Link"].join(""),
    ["portal", "LoginUrl"].join(""),
    ["portal", "StatusUrl"].join(""),
    ["ambassador", "PortalUrl"].join(""),
    ["ambassador", "PortalOrigin"].join(""),
    ["PUBLIC_AMBASSADOR", "_PORTAL_ORIGIN"].join(""),
  ]) {
    assert.equal(page.includes(token), false, `page contains ${token}`);
    assert.equal(client.includes(token), false, `runtime contains ${token}`);
    assert.equal(writer.includes(token), false, `writer contains ${token}`);
    assert.equal(fallbackRuntime.includes(token), false, `fallback config contains ${token}`);
  }
  assert.doesNotMatch(page, /applicationId|bitunix-ambassador-application|platformPageUrl|[?&]uid=/);
  assert.match(client, /apiBasePath\?: string/);
  assert.match(client, /publicBasePath\?: string/);
  assert.match(writer, /PUBLIC_API_BASE_PATH/);
  assert.match(writer, /PUBLIC_SITE_BASE_PATH/);
  assert.match(fallbackRuntime, /apiBasePath: "\/ambassador-api"/);
  assert.match(fallbackRuntime, /publicBasePath: "\/activity\/ambassador\/"/);
});

test("public source keeps the approved program, regional and multilingual UI", async () => {
  const [page, language, css] = await Promise.all([
    source("app/page.tsx"),
    source("lib/site-language.tsx"),
    source("app/globals.css"),
  ]);

  assert.match(page, /让影响力突破边界/);
  assert.match(page, /10 USDT/);
  assert.match(page, /Telegram/);
  assert.match(page, /Solicitar ahora/);
  assert.match(page, /Candidatar-se agora/);
  assert.match(page, /Comunidade · Status/);
  assert.match(page, /As atualizações chegarão por e-mail ou pelo contato preferido/);
  assert.match(page, /const latamCountries = \["Argentina", "Brazil", "Chile", "Colombia", "Ecuador", "Mexico", "Paraguay", "Peru", "Uruguay"\]/);
  assert.match(language, /"zh" \| "en" \| "es" \| "pt"/);
  assert.match(language, /\["en", "zh", "es", "pt"\]/);
  assert.match(language, /pt:\s*"Português"/);
  assert.match(language, /next === "pt" \? "pt-BR"/);
  const languageOptionsRule = css.match(/\.language-switcher-native-options\s*\{[^}]+\}/s)?.[0] ?? "";
  assert.match(languageOptionsRule, /height:\s*auto/);
  assert.doesNotMatch(languageOptionsRule, /overflow:\s*hidden/);
  assert.doesNotMatch(language, /ADMIN_STORAGE|LanguageScope/);
});

test("world map data is pinned at build time with no browser CDN dependency", async () => {
  const [page, packageText, lock, notice, builtNotice, deploy] = await Promise.all([
    source("app/page.tsx"),
    source("package.json"),
    source("package-lock.json"),
    source("public/THIRD_PARTY_NOTICES.txt"),
    source("dist/THIRD_PARTY_NOTICES.txt"),
    source("deploy-alibaba.sh"),
  ]);
  const manifest = JSON.parse(packageText);

  assert.equal(manifest.devDependencies["world-atlas"], "2.0.2");
  assert.equal(manifest.dependencies["world-atlas"], undefined);
  assert.match(lock, /"node_modules\/world-atlas"/);
  assert.match(page, /import worldTopologySource from "world-atlas\/countries-110m\.json"/);
  assert.match(page, /const bundledWorldTopology = worldTopologySource as unknown as WorldTopology/);
  assert.doesNotMatch(page, /cdn\.jsdelivr\.net|unpkg\.com|WORLD_DATA_URLS/);
  assert.doesNotMatch(deploy, /cdn\.jsdelivr\.net|unpkg\.com/);
  assert.match(deploy, /connect-src 'self';/);
  assert.match(notice, /world-atlas 2\.0\.2/);
  assert.match(notice, /Copyright 2013-2019 Michael Bostock/);
  assert.equal(builtNotice, notice);
});

test("community hub uses fixed regional links, local QR assets and public-safe guidance", async () => {
  const [page, css, scanner, repositoryScanner, languageSource] = await Promise.all([
    source("app/page.tsx"),
    source("app/globals.css"),
    source("scripts/security-scan-lib.mjs"),
    source("scripts/scan-public-repository.mjs"),
    source("lib/site-language.tsx"),
  ]);

  const communityUrls = [...page.matchAll(/url: "(https:\/\/t\.me\/\+[A-Za-z0-9_-]+)"/g)].map((match) => match[1]);
  assert.deepEqual(communityUrls, [
    "https://t.me/+R-xUrC9Pi5pkODY1",
    "https://t.me/+mTSUdOH-M9QxNTdl",
    "https://t.me/+wkrkXOrZgzQ2YWVl",
    "https://t.me/+hJthuhINHJdiOWU1",
  ]);
  const qrHashes = {
    "telegram-latam.svg": "a6f930b50c2441e6ab0979daf2b05f67f377cf55c57a3f769237d1afbd9aff36",
    "telegram-philippines.svg": "214dcb5d4d10f7e28c42804830221e08e4c6c2805fd44fa1d075ba03acbd51fd",
    "telegram-thailand.svg": "fcf60374107fdeaa0d3ab055e1392d9c63187c0d0e0b001a5013ab0318924817",
    "telegram-india.svg": "7aa116d90a992121b3b095e50bd13f70a2fdf0985991976cea218122b5257f32",
  };
  for (const [asset, expectedHash] of Object.entries(qrHashes)) {
    assert.match(page, new RegExp(`/assets/community/${asset.replace(".", "\\.")}`));
    const [publicSvg, builtSvg] = await Promise.all([
      source(`public/assets/community/${asset}`),
      source(`dist/assets/community/${asset}`),
    ]);
    assert.equal(createHash("sha256").update(publicSvg).digest("hex"), expectedHash);
    assert.equal(builtSvg, publicSvg);
  }

  assert.match(page, /function CommunityHubModal/);
  assert.match(page, /className="hero-community-launch"/);
  assert.match(page, /加入社群 · 查看进度/);
  assert.match(page, /公开咨询群/);
  assert.match(page, /Never post your UID, email, password, verification code, API key, API secret, or application details/);
  assert.match(page, /telegramCommunities\[activeRegion\.name\]/);
  assert.doesNotMatch(page, /telegramCommunities\[activeRegion\.name\]\s*\?\?/);
  assert.match(page, /target="_blank"/);
  assert.match(page, /rel="noopener noreferrer"/);
  assert.match(page, /referrerPolicy="no-referrer"/);
  assert.match(page, /role="dialog"/);
  assert.match(page, /aria-modal="true"/);
  assert.match(page, /event\.key === "Escape"/);
  assert.match(page, /element\.setAttribute\("inert", ""\)/);
  assert.match(page, /className="community-hub-status-policy" role="note"/);
  assert.match(page, /公开页面不提供登录或个人进度查询/);
  for (const token of [
    ["Portal", "Link"].join(""),
    ["portal", "StatusUrl"].join(""),
    ["portal", "LoginUrl"].join(""),
    ["data-portal", "-available"].join(""),
  ]) assert.equal(page.includes(token), false, `community page contains ${token}`);
  assert.doesNotMatch(page, /className="community-hub-grid" aria-live/);
  assert.match(page, /initialApplicationForMarket\(initialMarket\)/);
  assert.match(page, /initialMarket=\{selectedRegion\}/);
  assert.doesNotMatch(page, /@BOSCO_COMMUNITY/);
  assert.doesNotMatch(page, /window\.open|localStorage|sessionStorage|[?&]uid=/);
  assert.match(languageSource, /triggerRef\.current\?\.focus\(\)/);
  assert.doesNotMatch(languageSource, /activeElement\.blur\(\)/);

  assert.match(css, /\.community-hub-modal\s*\{/);
  assert.match(css, /max-height:\s*100dvh/);
  assert.match(css, /env\(safe-area-inset-top\)/);
  assert.match(css, /\.community-hub-region-tabs\s*\{/);
  assert.match(css, /\.community-hub-qr img\s*\{/);
  assert.match(css, /\.hero-community-slot\s*\{\s*flex:\s*0 0 100%;\s*display:\s*flex/);
  assert.match(css, /\.community-navigation-target:focus\s*\{[^}]*outline:\s*2px solid var\(--lime\)/s);
  assert.doesNotMatch(css, /@media \(max-width:\s*1700px\)[^}]*\.ambassador-pass[^}]*display:\s*none/);
  assert.match(scanner, /foreignObject/);
  assert.match(scanner, /animateMotion/);
  assert.match(scanner, /active URL or stylesheet expression/);
  assert.match(scanner, /strict rect\/path-only format/);
  assert.match(scanner, /event handler attribute/);
  assert.match(scanner, /SVG contains a link or external reference/);
  assert.match(repositoryScanner, /"ls-files", "-z"/);
  assert.match(repositoryScanner, /generated or ignored directory content must never be tracked/);
});

test("deployment is public-only and verifies the full negative route boundary", async () => {
  const [deploy, role, packageScript, intakeServer] = await Promise.all([
    source("deploy-alibaba.sh"),
    source("database/public-intake-role.sql.example"),
    source("scripts/package-public-release.sh"),
    source("public-intake/server.mjs"),
  ]);

  assert.match(deploy, /bitunix-ambassador-public/);
  assert.match(deploy, /127\.0\.0\.1:\$\{APP_PORT\}\/applications/);
  assert.match(deploy, /client_max_body_size 32k/);
  assert.match(deploy, /limit_req_zone/);
  assert.match(deploy, /limit_conn_zone/);
  assert.match(deploy, /log_format bitunix_ambassador_public/);
  assert.equal(deploy.includes("\\$request_method \\$server_protocol"), true);
  assert.doesNotMatch(deploy, /log_format[^\n]*\$(?:request_uri|uri|args)/);
  assert.match(deploy, /Strict-Transport-Security/);
  assert.match(deploy, /telegram-\[a-z-\]\+\\\.svg\\\$ "no-cache, must-revalidate"/);
  assert.match(deploy, /systemctl disable --now "\$\{LEGACY_APP_NAME\}"/);
  assert.match(deploy, /remote_rollback/);
  assert.match(deploy, /listen 80 default_server/);
  assert.match(deploy, /listen 443 ssl http2 default_server/);
  assert.match(deploy, /rm -f \/etc\/nginx\/sites-enabled\/default/);
  assert.match(deploy, /MemoryMax=256M/);
  assert.match(deploy, /TasksMax=64/);
  assert.match(deploy, /LimitNOFILE=4096/);
  assert.match(deploy, /curl -sSI -o \/dev\/null/);
  assert.match(deploy, /useradd --system/);
  assert.match(deploy, /User=\$\{APP_NAME\}/);
  assert.match(deploy, /non-allowlisted environment key/);
  assert.match(deploy, /\$request_uri != "\/ambassador-api\/applications"/);
  assert.match(deploy, /\/ambassador-api\/%2e\/applications/);
  assert.match(deploy, /\/ambassador-api\/applications\//);
  assert.match(deploy, /location = \/activity\/ambassador\/healthz \{ return 404; \}/);
  assert.match(deploy, /http:\/\/127\.0\.0\.1:\$\{APP_PORT\}\/healthz/);
  assert.doesNotMatch(deploy, /systemctl (?:enable|start|restart) "\$\{LEGACY_APP_NAME\}"/);
  assert.doesNotMatch(deploy, /legacy-was-(?:active|enabled)/);
  assert.match(deploy, /\/hedge-bot/);
  assert.doesNotMatch(deploy, /migrate-database|drizzle|company-dist/);
  assert.match(role, /GRANT INSERT \(/);
  assert.match(role, /REVOKE EXECUTE ON ALL FUNCTIONS/);
  assert.match(role, /REVOKE ALL PRIVILEGES \(%I\) ON TABLE %I\.%I FROM bitunix_ambassador_public/);
  assert.match(role, /no_extra_column_privileges/);
  assert.match(role, /CONNECTION LIMIT 4/);
  assert.match(role, /REVOKE CREATE, TEMPORARY ON DATABASE/);
  assert.doesNotMatch(role, /GRANT SELECT|GRANT UPDATE|GRANT DELETE/);
  assert.match(packageScript, /public-intake\/package-lock\.json/);
  assert.match(intakeServer, /NULLIF\(\$21,''\)::inet/);
  assert.match(intakeServer, /cannot_access_other_columns/);
  assert.match(intakeServer, /cannot_modify_public_relations/);
  assert.match(intakeServer, /cannot_access_other_sequences/);
  assert.match(intakeServer, /cannot_own_public_relations/);
});
