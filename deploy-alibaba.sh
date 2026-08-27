#!/usr/bin/env bash

set -Eeuo pipefail

# Public-only deployment. This archive never contains local administration,
# account maintenance, data-query, or partner integration code.

SERVER_IP="${SERVER_IP:-47.236.96.169}"
PUBLIC_DOMAIN="${PUBLIC_DOMAIN:-bitunix.${SERVER_IP}.sslip.io}"
SERVER_USER="${SERVER_USER:-root}"
REMOTE="${SERVER_USER}@${SERVER_IP}"
SSH_KEY_PATH="${SSH_KEY_PATH:-}"
APP_NAME="bitunix-ambassador-public"
LEGACY_APP_NAME="bitunix-ambassador"
APP_PORT="${PUBLIC_INTAKE_PORT:-3010}"
APP_ROOT="/var/www/${APP_NAME}"
ENV_FILE="/etc/bitunix-ambassador/public.env"
NGINX_SITE="bitunix-ambassador"
RELEASE_ID_IS_EXPLICIT=0
if [[ -n "${RELEASE_ID:-}" ]]; then RELEASE_ID_IS_EXPLICIT=1; fi
RELEASE_ID="${RELEASE_ID:-$(date -u +%Y%m%d%H%M%S)}"
REMOTE_ARCHIVE="/tmp/${APP_NAME}-${RELEASE_ID}.tar.gz"
REMOTE_STATE="/var/lib/${APP_NAME}/deployments/${RELEASE_ID}"
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMP_DIR="$(mktemp -d)"
ARCHIVE_PATH="${TEMP_DIR}/${APP_NAME}.tar.gz"
CONTROL_PATH="${TEMP_DIR}/ssh-control"
DEPLOY_APPLIED=0

[[ "${SERVER_IP}" =~ ^[0-9a-fA-F:.]+$ ]] || { echo "SERVER_IP contains invalid characters." >&2; exit 1; }
[[ "${PUBLIC_DOMAIN}" =~ ^[A-Za-z0-9.-]+$ ]] || { echo "PUBLIC_DOMAIN is not a valid hostname." >&2; exit 1; }
[[ "${SERVER_USER}" =~ ^[A-Za-z_][A-Za-z0-9_-]*$ ]] || { echo "SERVER_USER is invalid." >&2; exit 1; }
[[ "${APP_PORT}" =~ ^[0-9]+$ ]] && (( APP_PORT >= 1 && APP_PORT <= 65535 )) || { echo "PUBLIC_INTAKE_PORT is invalid." >&2; exit 1; }
[[ "${RELEASE_ID}" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "RELEASE_ID is invalid." >&2; exit 1; }

# Keep the array non-empty for Bash 3.2 with `set -u`, and ensure unattended
# deployment never falls back to an interactive password prompt.
SSH_IDENTITY_OPTIONS=(-o BatchMode=yes)
if [[ -n "${SSH_KEY_PATH}" ]]; then
  [[ -f "${SSH_KEY_PATH}" ]] || { printf 'SSH key does not exist: %s\n' "${SSH_KEY_PATH}" >&2; exit 1; }
  chmod 600 "${SSH_KEY_PATH}"
  SSH_IDENTITY_OPTIONS=(-i "${SSH_KEY_PATH}" -o IdentitiesOnly=yes)
fi

SSH_OPTIONS=(
  "${SSH_IDENTITY_OPTIONS[@]}"
  -o ControlMaster=auto
  -o ControlPersist=180
  -o ControlPath="${CONTROL_PATH}"
  -o ServerAliveInterval=30
)

connect_ssh() {
  ssh \
    "${SSH_IDENTITY_OPTIONS[@]}" \
    -o ControlMaster=yes \
    -o ControlPersist=180 \
    -o ControlPath="${CONTROL_PATH}" \
    -o ServerAliveInterval=30 \
    -Nf "${REMOTE}"
}

remote_rollback() {
  ssh "${SSH_OPTIONS[@]}" "${REMOTE}" \
    "APP_NAME='${APP_NAME}' LEGACY_APP_NAME='${LEGACY_APP_NAME}' APP_ROOT='${APP_ROOT}' NGINX_SITE='${NGINX_SITE}' STATE_DIR='${REMOTE_STATE}' bash -s" <<'REMOTE_ROLLBACK'
set -u
[[ -d "${STATE_DIR}" ]] || exit 0
set +e
if [[ -s "${STATE_DIR}/previous-release" ]]; then
  PREVIOUS_RELEASE="$(cat "${STATE_DIR}/previous-release")"
  [[ -d "${PREVIOUS_RELEASE}" ]] && ln -sfn "${PREVIOUS_RELEASE}" "${APP_ROOT}/current"
  [[ -f "${STATE_DIR}/nginx.backup" ]] && cp "${STATE_DIR}/nginx.backup" "/etc/nginx/sites-available/${NGINX_SITE}"
  UNIT_PATH="/etc/systemd/system/${APP_NAME}.service"
  [[ -f "${STATE_DIR}/unit.backup" ]] && cp "${STATE_DIR}/unit.backup" "${UNIT_PATH}"
  systemctl daemon-reload
  systemctl restart "${APP_NAME}"
fi
# The legacy full service is never a rollback target. On the first public
# migration, keep the new restrictive Nginx/current release in place even if
# external verification fails, so the server fails closed instead of reopening it.
systemctl disable --now "${LEGACY_APP_NAME}"
systemctl mask "${LEGACY_APP_NAME}" >/dev/null 2>&1 || true
nginx -t && systemctl reload nginx
REMOTE_ROLLBACK
}

cleanup() {
  local exit_code=$?
  if [[ "${exit_code}" -ne 0 && "${DEPLOY_APPLIED}" -eq 1 ]]; then
    printf '\n[rollback] External verification failed; restoring only a previous public release, or remaining fail-closed on first migration.\n' >&2
    remote_rollback || true
  fi
  ssh "${SSH_IDENTITY_OPTIONS[@]}" -o ControlPath="${CONTROL_PATH}" -O exit "${REMOTE}" >/dev/null 2>&1 || true
  rm -rf "${TEMP_DIR}"
  trap - EXIT
  exit "${exit_code}"
}
trap cleanup EXIT

verify_public() {
  local base="https://${PUBLIC_DOMAIN}"
  local status headers body

  status="$(curl -sS -o /dev/null -w '%{http_code}' "${base}/")"
  [[ "${status}" == "308" || "${status}" == "301" ]]
  curl -fsS "${base}/activity/ambassador/" >/dev/null
  body="$(curl -fsS "${base}/activity/ambassador/release-id.txt")"
  if [[ "${VERIFY_ONLY:-0}" == "1" && "${RELEASE_ID_IS_EXPLICIT}" -eq 0 ]]; then
    [[ "${body}" =~ ^[A-Za-z0-9._-]{1,64}$ ]]
  else
    [[ "${body}" == "${RELEASE_ID}" ]]
  fi
  headers="$(curl -fsSI "${base}/activity/ambassador/")"
  grep -Eqi $'^strict-transport-security: max-age=31536000; includeSubDomains\r?$' <<<"${headers}"

  for method in GET HEAD OPTIONS PUT PATCH DELETE; do
    if [[ "${method}" == "HEAD" ]]; then
      status="$(curl -sSI -o /dev/null -w '%{http_code}' "${base}/ambassador-api/applications")"
    else
      status="$(curl -sS -X "${method}" -o /dev/null -w '%{http_code}' "${base}/ambassador-api/applications")"
    fi
    [[ "${status}" == "405" ]]
  done

  local admin_segment="ad""min"
  local ambassador_segment="ambas""sador"
  local partner_segment="part""ner-"
  local private_paths=(
    "/${admin_segment}" "/${admin_segment}/" "/%61dmin" "/${ambassador_segment}" "/${ambassador_segment}/"
    "/api" "/api/" "/api/applications" "/api/${ambassador_segment}-auth" "/api/${ambassador_segment}-accounts"
    "/api/${partner_segment}connection" "/api/${partner_segment}performance" "/account" "/login" "/hedge-bot"
    "/activity/ambassador/healthz" "/ambassador-api/healthz" "/ambassador-api/private"
  )
  for private_path in "${private_paths[@]}"; do
    status="$(curl --path-as-is -sS -o /dev/null -w '%{http_code}' "${base}${private_path}")"
    [[ "${status}" == "404" ]]
  done

  local noncanonical_application_paths=(
    "/ambassador-api//applications"
    "/ambassador-api/%61pplications"
    "/ambassador-api/%2e/applications"
    "/ambassador-api/x/../applications"
    "/ambassador-api/applications/"
    "/ambassador-api/applications?uid=verification-canary"
  )
  for request_path in "${noncanonical_application_paths[@]}"; do
    status="$(curl --path-as-is -sS -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' --data '{}' "${base}${request_path}")"
    [[ "${status}" == "404" ]]
  done

  # Keep the TLS SNI on the real domain but send an unknown HTTP Host. Nginx
  # must close the request through the explicit default server (curl reports
  # the intentional 444 close as status 000 and a non-zero transport result).
  status="$(curl -s -H 'Host: unexpected.invalid' -o /dev/null -w '%{http_code}' "${base}/activity/ambassador/" || true)"
  [[ "${status}" == "000" ]]

  status="$(curl -sS -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/jsonx' --data '{}' "${base}/ambassador-api/applications")"
  [[ "${status}" == "415" ]]
  status="$(curl -sS -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' --data 'null' "${base}/ambassador-api/applications")"
  [[ "${status}" == "400" ]]

  if [[ "${VERIFY_LIVE_POST:-1}" == "1" ]]; then
    local payload response_file
    response_file="${TEMP_DIR}/post-response.json"
    payload="$(printf '{"fullName":"Deployment verification %s","uid":"999999999","email":"deployment-verification+%s@example.invalid","market":"菲律宾","latamCountry":"","city":"Manila","language":"English / Filipino","contactMethod":"Telegram","contact":"deployment_verification","accountType":"我是普通用户","communitySize":"尚未建立","monthlyInvites":"1–10人","introduction":"AUTOMATED_DEPLOYMENT_VERIFICATION release=%s","methods":["线上社群"],"channels":["Telegram"],"referralPreference":"我已了解并可接受","referralAcknowledged":true,"privacyConsent":true,"ruleConsent":true}' "${RELEASE_ID}" "${RELEASE_ID}" "${RELEASE_ID}")"
    status="$(curl -sS -o "${response_file}" -w '%{http_code}' -X POST \
      -H 'Content-Type: application/json' --data-binary "${payload}" \
      "${base}/ambassador-api/applications")"
    [[ "${status}" == "201" ]]
    grep -Eq '^\{"accepted":true\}$' "${response_file}"
    printf '[verify] One identifiable deployment-verification application was inserted: release %s\n' "${RELEASE_ID}"
  fi
}

if [[ "${VERIFY_ONLY:-0}" == "1" ]]; then
  verify_public
  exit 0
fi

cd "${PROJECT_DIR}"
printf '\n[1/6] Installing reproducible local dependencies and verifying the public tree...\n'
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
RELEASE_ID="${RELEASE_ID}" OUTPUT_ARCHIVE="${ARCHIVE_PATH}" npm run package:public

connect_ssh

printf '\n[2/6] Validating the server-side write-only runtime environment...\n'
ssh "${SSH_OPTIONS[@]}" "${REMOTE}" \
  "ENV_FILE='${ENV_FILE}' bash -s" <<'REMOTE_ENV_CHECK'
set -Eeuo pipefail
[[ -f "${ENV_FILE}" && ! -L "${ENV_FILE}" ]] || { echo "Missing regular file ${ENV_FILE}. Create it from public-intake/public.env.example." >&2; exit 1; }
[[ "$(stat -c '%U:%G' "${ENV_FILE}")" == "root:root" ]] || { echo "${ENV_FILE} must be owned by root:root." >&2; exit 1; }
MODE="$(stat -c '%a' "${ENV_FILE}")"
[[ "${MODE}" == "600" ]] || { echo "${ENV_FILE} must have mode 600." >&2; exit 1; }
declare -A SEEN_ENV_KEYS=()
while IFS= read -r ENV_LINE || [[ -n "${ENV_LINE}" ]]; do
  [[ -z "${ENV_LINE}" || "${ENV_LINE}" =~ ^[[:space:]]*# ]] && continue
  [[ "${ENV_LINE}" =~ ^([A-Z][A-Z0-9_]*)= ]] || { echo "${ENV_FILE} contains an invalid entry." >&2; exit 1; }
  ENV_KEY="${BASH_REMATCH[1]}"
  case "${ENV_KEY}" in
    PUBLIC_DATABASE_URL|PUBLIC_HOST|PORT|DATABASE_SSL|PUBLIC_DATABASE_CA_FILE|PUBLIC_IP_GEO_ENDPOINT) ;;
    *) echo "${ENV_FILE} contains a non-allowlisted environment key: ${ENV_KEY}" >&2; exit 1 ;;
  esac
  [[ -z "${SEEN_ENV_KEYS[${ENV_KEY}]:-}" ]] || { echo "${ENV_FILE} contains duplicate key: ${ENV_KEY}" >&2; exit 1; }
  SEEN_ENV_KEYS[${ENV_KEY}]=1
done < "${ENV_FILE}"
[[ -n "${SEEN_ENV_KEYS[PUBLIC_DATABASE_URL]:-}" ]] || { echo "${ENV_FILE} must define PUBLIC_DATABASE_URL." >&2; exit 1; }
grep -Eq '^PUBLIC_DATABASE_URL=postgres(ql)?://bitunix_ambassador_public:' "${ENV_FILE}" || {
  echo "PUBLIC_DATABASE_URL must use the dedicated bitunix_ambassador_public role." >&2
  exit 1
}
REMOTE_ENV_CHECK

printf '\n[3/6] Uploading the allowlisted public release...\n'
scp "${SSH_OPTIONS[@]}" "${ARCHIVE_PATH}" "${REMOTE}:${REMOTE_ARCHIVE}"

printf '\n[4/6] Installing the public landing and loopback intake service...\n'
ssh "${SSH_OPTIONS[@]}" "${REMOTE}" \
  "APP_NAME='${APP_NAME}' LEGACY_APP_NAME='${LEGACY_APP_NAME}' APP_PORT='${APP_PORT}' APP_ROOT='${APP_ROOT}' ENV_FILE='${ENV_FILE}' NGINX_SITE='${NGINX_SITE}' RELEASE_ID='${RELEASE_ID}' REMOTE_ARCHIVE='${REMOTE_ARCHIVE}' STATE_DIR='${REMOTE_STATE}' PUBLIC_DOMAIN='${PUBLIC_DOMAIN}' bash -s" <<'REMOTE_INSTALL'
set -Eeuo pipefail

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq nginx curl ca-certificates gnupg iproute2 >/dev/null
NODE_MAJOR=0
if command -v node >/dev/null 2>&1; then NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"; fi
if [[ "${NODE_MAJOR}" -lt 22 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi

if ! getent group "${APP_NAME}" >/dev/null; then
  groupadd --system "${APP_NAME}"
fi
if ! id -u "${APP_NAME}" >/dev/null 2>&1; then
  useradd --system --gid "${APP_NAME}" --home-dir /nonexistent --no-create-home --shell /usr/sbin/nologin "${APP_NAME}"
fi
[[ "$(id -gn "${APP_NAME}")" == "${APP_NAME}" ]] || { echo "${APP_NAME} must use its dedicated system group." >&2; exit 1; }
[[ "$(getent passwd "${APP_NAME}" | cut -d: -f7)" == "/usr/sbin/nologin" ]] || { echo "${APP_NAME} must be a non-login system account." >&2; exit 1; }

RELEASE_DIR="${APP_ROOT}/releases/${RELEASE_ID}"
mkdir -p "${RELEASE_DIR}" "${STATE_DIR}"
tar -xzf "${REMOTE_ARCHIVE}" -C "${RELEASE_DIR}"
rm -f "${REMOTE_ARCHIVE}"

EXPECTED_FILES="$(mktemp)"
ACTUAL_FILES="$(mktemp)"
cat > "${EXPECTED_FILES}" <<'FILES'
public-intake/app.mjs
public-intake/package-lock.json
public-intake/package.json
public-intake/server.mjs
FILES
find "${RELEASE_DIR}/public-intake" -type f -printf 'public-intake/%f\n' | sort > "${ACTUAL_FILES}"
diff -u "${EXPECTED_FILES}" "${ACTUAL_FILES}"
rm -f "${EXPECTED_FILES}" "${ACTUAL_FILES}"
if find "${RELEASE_DIR}/dist" -type f -name '*.map' -print -quit | grep -q .; then
  echo 'Source maps are forbidden in the public release.' >&2
  exit 1
fi

cd "${RELEASE_DIR}/public-intake"
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
chown -R root:root "${RELEASE_DIR}"
find "${RELEASE_DIR}" -type d -exec chmod 755 {} +
find "${RELEASE_DIR}" -type f -exec chmod 644 {} +

PREVIOUS_RELEASE=""
if [[ -L "${APP_ROOT}/current" ]]; then PREVIOUS_RELEASE="$(readlink -f "${APP_ROOT}/current" || true)"; fi
printf '%s' "${PREVIOUS_RELEASE}" > "${STATE_DIR}/previous-release"
NGINX_CONFIG_PATH="/etc/nginx/sites-available/${NGINX_SITE}"
if [[ -f "${NGINX_CONFIG_PATH}" ]]; then cp "${NGINX_CONFIG_PATH}" "${STATE_DIR}/nginx.backup"; fi
UNIT_PATH="/etc/systemd/system/${APP_NAME}.service"
if [[ -f "${UNIT_PATH}" ]]; then cp "${UNIT_PATH}" "${STATE_DIR}/unit.backup"; fi

rollback_on_error() {
  local exit_code=$?
  trap - ERR
  set +e
  if [[ -n "${PREVIOUS_RELEASE}" && -d "${PREVIOUS_RELEASE}" ]]; then
    ln -sfn "${PREVIOUS_RELEASE}" "${APP_ROOT}/current"
    [[ -f "${STATE_DIR}/nginx.backup" ]] && cp "${STATE_DIR}/nginx.backup" "${NGINX_CONFIG_PATH}"
    [[ -f "${STATE_DIR}/unit.backup" ]] && cp "${STATE_DIR}/unit.backup" "${UNIT_PATH}"
    systemctl daemon-reload
    systemctl restart "${APP_NAME}"
  fi
  systemctl disable --now "${LEGACY_APP_NAME}"
  systemctl mask "${LEGACY_APP_NAME}" >/dev/null 2>&1 || true
  nginx -t && systemctl reload nginx
  exit "${exit_code}"
}
trap rollback_on_error ERR

ln -sfn "${RELEASE_DIR}" "${APP_ROOT}/current"

cat > "${UNIT_PATH}" <<SERVICE
[Unit]
Description=Bitunix Ambassador public application intake
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${APP_NAME}
Group=${APP_NAME}
WorkingDirectory=${APP_ROOT}/current/public-intake
Environment=NODE_ENV=production
EnvironmentFile=${ENV_FILE}
Environment=PUBLIC_HOST=${PUBLIC_DOMAIN}
Environment=PORT=${APP_PORT}
ExecStart=/usr/bin/node server.mjs
Restart=always
RestartSec=3
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
PrivateDevices=true
ProtectSystem=strict
ProtectHome=true
ProtectHostname=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectKernelLogs=true
ProtectControlGroups=true
ProtectClock=true
ProtectProc=invisible
ProcSubset=pid
LockPersonality=true
KeyringMode=private
RemoveIPC=true
RestrictSUIDSGID=true
RestrictRealtime=true
RestrictNamespaces=true
CapabilityBoundingSet=
AmbientCapabilities=
SystemCallArchitectures=native
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
MemoryMax=256M
TasksMax=64
LimitNOFILE=4096

[Install]
WantedBy=multi-user.target
SERVICE

systemctl daemon-reload
systemctl enable "${APP_NAME}" >/dev/null
systemctl restart "${APP_NAME}"

READY=0
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${APP_PORT}/healthz" >/dev/null 2>&1; then READY=1; break; fi
  sleep 1
done
if [[ "${READY}" -ne 1 ]]; then journalctl -u "${APP_NAME}" -n 80 --no-pager || true; false; fi

WRONG_HOST_STATUS="$(curl -sS -o /dev/null -w '%{http_code}' -X POST -H 'Host: unexpected.invalid' -H 'Content-Type: application/json' --data '{}' "http://127.0.0.1:${APP_PORT}/applications")"
[[ "${WRONG_HOST_STATUS}" == "421" ]]

cat > "${NGINX_CONFIG_PATH}" <<NGINX
limit_req_zone \$binary_remote_addr zone=bitunix_ambassador_intake:10m rate=10r/m;
limit_conn_zone \$binary_remote_addr zone=bitunix_ambassador_connections:10m;
log_format bitunix_ambassador_public escape=json '[\$time_iso8601] "\$request_method \$server_protocol" \$status \$body_bytes_sent \$request_time';
map \$uri \$bitunix_ambassador_cache_control {
    default "no-store";
    ~^/activity/ambassador/assets/community/telegram-[a-z-]+\.svg\$ "no-cache, must-revalidate";
    ~^/activity/ambassador/assets/ "public, max-age=3600";
}

server {
    listen 80 default_server;
    server_name _;
    return 444;
}

server {
    listen 443 ssl http2 default_server;
    server_name _;
    ssl_certificate /etc/letsencrypt/live/${PUBLIC_DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${PUBLIC_DOMAIN}/privkey.pem;
    return 444;
}

server {
    listen 80;
    server_name ${PUBLIC_DOMAIN};
    if (\$host != ${PUBLIC_DOMAIN}) { return 444; }

    access_log /var/log/nginx/bitunix-ambassador-public-access.log bitunix_ambassador_public;
    error_log /var/log/nginx/bitunix-ambassador-public-error.log crit;
    location ^~ /.well-known/acme-challenge/ { root /var/www/html; }
    location / { return 308 https://${PUBLIC_DOMAIN}\$request_uri; }
}

server {
    listen 443 ssl http2;
    server_name ${PUBLIC_DOMAIN};
    if (\$host != ${PUBLIC_DOMAIN}) { return 444; }

    access_log /var/log/nginx/bitunix-ambassador-public-access.log bitunix_ambassador_public;
    error_log /var/log/nginx/bitunix-ambassador-public-error.log crit;

    ssl_certificate /etc/letsencrypt/live/${PUBLIC_DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${PUBLIC_DOMAIN}/privkey.pem;
    server_tokens off;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    add_header X-Frame-Options "DENY" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" always;
    add_header Cache-Control \$bitunix_ambassador_cache_control always;

    location = /activity/ambassador { return 308 /activity/ambassador/; }
    location = /activity/ambassador/healthz { return 404; }
    location = /activity/ambassador/index.html {
        alias ${APP_ROOT}/current/dist/index.html;
    }
    location = /activity/ambassador/ambassador-runtime-config.js {
        alias ${APP_ROOT}/current/dist/ambassador-runtime-config.js;
    }
    location ^~ /activity/ambassador/assets/ {
        alias ${APP_ROOT}/current/dist/assets/;
        autoindex off;
        limit_except GET HEAD { deny all; }
    }
    location ^~ /activity/ambassador/ {
        alias ${APP_ROOT}/current/dist/;
        index index.html;
        autoindex off;
        limit_except GET HEAD { deny all; }
    }

    location = /ambassador-api/applications {
        if (\$request_uri != "/ambassador-api/applications") { return 404; }
        if (\$request_method != POST) { return 405; }
        limit_req zone=bitunix_ambassador_intake burst=4 nodelay;
        limit_req_status 429;
        limit_conn bitunix_ambassador_connections 2;
        client_max_body_size 32k;
        proxy_request_buffering on;
        proxy_pass http://127.0.0.1:${APP_PORT}/applications;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_connect_timeout 5s;
        proxy_read_timeout 15s;
    }

    location ^~ /ambassador-api/ { return 404; }
    location = /api { return 404; }
    location ^~ /api/ { return 404; }
    location = /admin { return 404; }
    location ^~ /admin/ { return 404; }
    location = /ambassador { return 404; }
    location ^~ /ambassador/ { return 404; }
    location = /account { return 404; }
    location ^~ /account/ { return 404; }
    location = /login { return 404; }
    location = /hedge-bot { return 404; }
    location ^~ /hedge-bot/ { return 404; }
    location = / { return 308 /activity/ambassador/; }
    location / { return 404; }
}
NGINX

ln -sfn "${NGINX_CONFIG_PATH}" "/etc/nginx/sites-enabled/${NGINX_SITE}"
rm -f /etc/nginx/sites-enabled/default
nginx -t
# Keep this idempotent when an earlier public deployment has already masked
# the legacy unit. `systemctl disable --now` returns non-zero for an already
# masked unit and would otherwise roll back an otherwise healthy deployment.
if systemctl is-active --quiet "${LEGACY_APP_NAME}"; then
  systemctl stop "${LEGACY_APP_NAME}"
fi
if systemctl is-enabled --quiet "${LEGACY_APP_NAME}"; then
  systemctl disable "${LEGACY_APP_NAME}"
fi
systemctl mask "${LEGACY_APP_NAME}" >/dev/null 2>&1 || true
systemctl enable nginx >/dev/null
systemctl reload nginx

curl -fsS --resolve "${PUBLIC_DOMAIN}:443:127.0.0.1" "https://${PUBLIC_DOMAIN}/activity/ambassador/" >/dev/null
curl -fsS "http://127.0.0.1:${APP_PORT}/healthz" >/dev/null
[[ "$(curl -sS --resolve "${PUBLIC_DOMAIN}:443:127.0.0.1" -o /dev/null -w '%{http_code}' "https://${PUBLIC_DOMAIN}/activity/ambassador/healthz")" == "404" ]]
[[ "$(curl -sS --resolve "${PUBLIC_DOMAIN}:443:127.0.0.1" -o /dev/null -w '%{http_code}' "https://${PUBLIC_DOMAIN}/admin")" == "404" ]]

[[ "$(ss -H -lnt "sport = :${APP_PORT}" | awk '{print $4}')" == "127.0.0.1:${APP_PORT}" ]]
! ss -H -lnt 'sport = :3000' | grep -q .
! ss -H -lnt 'sport = :5432' | awk '{print $4}' | grep -Eq '^(0\.0\.0\.0:|\[::\]:|\*:)'
! systemctl is-active --quiet "${LEGACY_APP_NAME}"
! systemctl is-enabled --quiet "${LEGACY_APP_NAME}"

trap - ERR
REMOTE_INSTALL
DEPLOY_APPLIED=1

printf '\n[5/6] Verifying HTTPS, dynamic health, method controls, private 404s, and the optional live POST...\n'
verify_public

printf '\n[6/6] Finalizing the verified public release...\n'
ssh "${SSH_OPTIONS[@]}" "${REMOTE}" \
  "STATE_DIR='${REMOTE_STATE}' bash -s" <<'REMOTE_FINALIZE'
set -Eeuo pipefail
[[ "${STATE_DIR}" == /var/lib/bitunix-ambassador-public/deployments/* ]]
rm -rf "${STATE_DIR}"
REMOTE_FINALIZE
DEPLOY_APPLIED=0

printf '\nPublic-only deployment completed: https://%s/activity/ambassador/\n' "${PUBLIC_DOMAIN}"
printf 'The legacy full platform service is stopped and disabled. No local administration code was uploaded.\n'
