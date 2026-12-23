#!/bin/bash
set -e

VPS_HOST="34.15.181.87"
VPS_USER="barramee27"
VPS_DIR="/var/www/playxonotic"
RSYNC_OPTS="-avz --no-o --no-g --rsync-path='sudo rsync'"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=== Building frontend ==="
cd "${SCRIPT_DIR}/../frontend"
npm run build
# Pre-compress hashed JS/CSS assets for nginx gzip_static
find dist/assets -type f \( -name '*.js' -o -name '*.css' \) -exec gzip -9 -k -f {} +
echo "Frontend built."

echo "=== Deploying to GCP (${VPS_USER}@${VPS_HOST}) ==="

echo "Uploading backend..."
rsync -avz --no-o --no-g --rsync-path="sudo rsync" --exclude='node_modules' --exclude='.env' \
  "${SCRIPT_DIR}/../backend/" "${VPS_USER}@${VPS_HOST}:${VPS_DIR}/backend/"

echo "Uploading frontend..."
rsync -avz --no-o --no-g --omit-dir-times --rsync-path="sudo rsync" \
  "${SCRIPT_DIR}/../frontend/dist/" "${VPS_USER}@${VPS_HOST}:${VPS_DIR}/frontend/"
ssh "${VPS_USER}@${VPS_HOST}" "sudo chown -R ubuntu:ubuntu ${VPS_DIR}/frontend/"

echo "Uploading proxy..."
rsync -avz --no-o --no-g --rsync-path="sudo rsync" --exclude='node_modules' --exclude='.env' \
  "${SCRIPT_DIR}/../proxy/" "${VPS_USER}@${VPS_HOST}:${VPS_DIR}/proxy/"

GAME_BUILD="${SCRIPT_DIR}/../../xonotic-web-port/source/darkplaces"
if [ -f "${GAME_BUILD}/darkplaces-wasm.html" ]; then
  echo "Pre-compressing game HTML/JS/WASM..."
  gzip -9 -k -f "${GAME_BUILD}/darkplaces-wasm.html" "${GAME_BUILD}/darkplaces-wasm.js" "${GAME_BUILD}/darkplaces-wasm.wasm"
  echo "Uploading rebuilt game WASM files..."
  rsync -avz --no-o --no-g --rsync-path="sudo rsync" \
    "${GAME_BUILD}/darkplaces-wasm.html" "${GAME_BUILD}/darkplaces-wasm.html.gz" \
    "${GAME_BUILD}/darkplaces-wasm.js" "${GAME_BUILD}/darkplaces-wasm.js.gz" \
    "${GAME_BUILD}/darkplaces-wasm.wasm" "${GAME_BUILD}/darkplaces-wasm.wasm.gz" \
    "${VPS_USER}@${VPS_HOST}:${VPS_DIR}/game/"
  if [ -f "${GAME_BUILD}/darkplaces-wasm.data" ]; then
    rsync -avz --no-o --no-g --rsync-path="sudo rsync" \
      "${GAME_BUILD}/darkplaces-wasm.data" "${VPS_USER}@${VPS_HOST}:${VPS_DIR}/game/"
  fi
  ssh "${VPS_USER}@${VPS_HOST}" "sudo chown ubuntu:ubuntu ${VPS_DIR}/game/darkplaces-wasm.*"
  echo "Game files uploaded."
else
  echo "No rebuilt game files found -- skipping game upload."
fi

echo "Restarting backend & proxy via PM2..."
ssh "${VPS_USER}@${VPS_HOST}" "sudo pm2 restart xon-backend xon-proxy && sudo nginx -t && sudo systemctl reload nginx"

echo ""
echo "=== Deploy complete ==="
