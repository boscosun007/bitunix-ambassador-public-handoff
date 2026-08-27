#!/usr/bin/env bash

set -Eeuo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RELEASE_ID="${RELEASE_ID:-$(date -u +%Y%m%d%H%M%S)}"
OUTPUT_ARCHIVE="${OUTPUT_ARCHIVE:-${PROJECT_DIR}/outputs/bitunix-ambassador-public-${RELEASE_ID}.tar.gz}"
TEMP_DIR="$(mktemp -d)"
STAGE_DIR="${TEMP_DIR}/public-release"

cleanup() {
  rm -rf "${TEMP_DIR}"
}
trap cleanup EXIT

cd "${PROJECT_DIR}"
RELEASE_ID="${RELEASE_ID}" npm run build

mkdir -p "${STAGE_DIR}/dist" "${STAGE_DIR}/public-intake" "$(dirname "${OUTPUT_ARCHIVE}")"
cp -R dist/. "${STAGE_DIR}/dist/"
cp public-intake/app.mjs public-intake/server.mjs public-intake/package.json public-intake/package-lock.json "${STAGE_DIR}/public-intake/"

node scripts/scan-public-artifact.mjs "${STAGE_DIR}/dist" "${STAGE_DIR}/public-intake"

COPYFILE_DISABLE=1 tar --no-xattrs -C "${STAGE_DIR}" -czf "${OUTPUT_ARCHIVE}" dist public-intake
printf '%s\n' "${OUTPUT_ARCHIVE}"
