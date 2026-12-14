#!/usr/bin/env bash
# BillSettle deploy: installs one bundle built by GitHub Actions on this VPS.
#
# Installed ONCE by hand as root (see deploy/README.md):
#   install -o root -g root -m 0755 deploy/billsettle-deploy.sh /usr/local/bin/billsettle-deploy
# The pipeline can only *run* it (sudoers), never change it. To update it, reinstall it by hand.
#
# Usage (from the deploy user):  sudo /usr/local/bin/billsettle-deploy <production|development> <40-char git sha>
# Reads:  /home/deploy/incoming/<sha>.tgz   (static/{super,admin,customer}/, server/, landing/ for production)
#
# Never touches: server .env files, server uploads/, ecosystem.config.cjs, the landing .env, other sites.
# Order: API first (health-checked, rolled back on failure) -> static sites (directory swap) -> landing (built in a
# staging folder, swapped in, health-checked, rolled back on failure). Old versions go to /var/backups/billsettle.
set -Eeuo pipefail
umask 022

die() { echo "deploy: ERROR: $*" >&2; exit 1; }
log() { echo "deploy: $*"; }

[[ $EUID -eq 0 ]] || die "must run as root (via sudo)"
[[ $# -eq 2 ]] || die "usage: billsettle-deploy <production|development> <git sha>"
ENVIRONMENT=$1
SHA=$2
[[ $ENVIRONMENT =~ ^(production|development)$ ]] || die "unknown environment"
[[ $SHA =~ ^[0-9a-f]{40}$ ]] || die "invalid sha"

# ---- this server's layout (from pm2 describe / nginx -T) ----
NODE_BIN=/root/.nvm/versions/node/v24.19.0/bin
export PATH="$NODE_BIN:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
export PM2_HOME=/root/.pm2
case $ENVIRONMENT in
  production)
    DOMAIN=billsettle.tech
    API_PM2=billsettle-server; API_PORT=3009
    LANDING_PM2=billsettle-landing; LANDING_PORT=3008; LANDING_DIR=/var/www/billsettle.tech
    ;;
  development)
    DOMAIN=eatwana.in
    API_PM2=restaurant-api; API_PORT=3004
    LANDING_PM2=""   # no landing site on dev
    ;;
esac
API_DIR=/var/www/server.$DOMAIN
STATIC_APPS=(super admin customer)
BUNDLE=/home/deploy/incoming/$SHA.tgz
KEEP_BACKUPS=5

exec 9>/var/lock/billsettle-deploy.lock
flock -w 600 9 || die "another deploy is still running"

[[ -f $BUNDLE ]] || die "bundle not found: $BUNDLE"
[[ -d $API_DIR ]] || die "missing $API_DIR"
command -v pm2 >/dev/null || die "pm2 not found in $NODE_BIN"

STAMP=$(date +%Y%m%d-%H%M%S)
BACKUP=/var/backups/billsettle/$ENVIRONMENT/$STAMP-${SHA:0:7}
WORK=$(mktemp -d /var/tmp/billsettle-deploy.XXXXXX)
trap 'rm -rf "$WORK"' EXIT
install -d -m 0700 /var/backups/billsettle   # backups can contain old web folders: root only
mkdir -p "$BACKUP"

log "$ENVIRONMENT ${SHA:0:7}: unpacking"
tar --no-same-owner --no-same-permissions -xzf "$BUNDLE" -C "$WORK"
[[ -f $WORK/server/package.json && -f $WORK/server/index.js ]] || die "bundle has no server/"
for app in "${STATIC_APPS[@]}"; do
  [[ -f $WORK/static/$app/index.html ]] || die "bundle has no static/$app/index.html"
done
if [[ -n $LANDING_PM2 ]]; then [[ -f $WORK/landing/package.json ]] || die "bundle has no landing/"; fi

wait_healthy() { # url, seconds
  local url=$1 tries=$2
  for ((i = 0; i < tries; i++)); do
    curl -fsS -m 5 -o /dev/null "$url" && return 0
    sleep 1
  done
  return 1
}

# Files on the server that are not part of the repo and must survive every deploy.
API_KEEP=(--exclude=/node_modules/ --exclude=/uploads/ --exclude='/.env*' --exclude=/ecosystem.config.cjs)

# ---------------- 1. API ----------------
log "API: backing up $API_DIR (code only; uploads and .env are never touched)"
tar -czf "$BACKUP/server.tgz" -C "$API_DIR" --exclude=./node_modules --exclude=./uploads --exclude='./.env*' .

restore_api() {
  log "API: ROLLING BACK to the previous version"
  local old=$WORK/server-previous
  mkdir -p "$old"
  tar -xzf "$BACKUP/server.tgz" -C "$old"
  rsync -a --delete "${API_KEEP[@]}" "$old/" "$API_DIR/"
  (cd "$API_DIR" && npm ci --omit=dev --no-audit --no-fund) || true
  pm2 reload "$API_PM2" || pm2 restart "$API_PM2" || true
  if wait_healthy "http://127.0.0.1:$API_PORT/api/v1/health" 45; then
    log "API: previous version is back and healthy"
  else
    log "!!! API IS DOWN: the previous version did not come back healthy either. Act now:"
    log "!!!   pm2 logs $API_PM2 --lines 50 --nostream   |   billsettle-rollback $ENVIRONMENT"
  fi
}

log "API: installing new code into $API_DIR"
rsync -a --delete "${API_KEEP[@]}" "$WORK/server/" "$API_DIR/"
# npm on the VPS skips install scripts it hasn't approved (allow-scripts), so prove bcrypt's prebuilt binary loads.
if ! (cd "$API_DIR" && npm ci --omit=dev --no-audit --no-fund && node -e "require('bcrypt')"); then
  restore_api; die "npm ci failed, or bcrypt does not load, for the API (rolled back)"
fi
pm2 reload "$API_PM2"
if ! wait_healthy "http://127.0.0.1:$API_PORT/api/v1/health" 45; then
  pm2 logs "$API_PM2" --lines 40 --nostream || true
  restore_api
  die "API did not become healthy (rolled back). Check its .env, e.g. SETTINGS_ENCRYPTION_KEY."
fi
log "API: healthy"

# ---------------- 2. static sites (super / admin / customer) ----------------
for app in "${STATIC_APPS[@]}"; do
  live=/var/www/$app.$DOMAIN
  new=/var/www/.$app.$DOMAIN.new
  rm -rf "$new"
  mkdir -p "$new"
  rsync -a "$WORK/static/$app/" "$new/"
  [[ -d $live/.well-known ]] && cp -a "$live/.well-known" "$new/"   # certbot challenges, if any
  chmod 755 "$new"
  if [[ -d $live ]]; then mv "$live" "$BACKUP/$app"; fi
  mv "$new" "$live"
  log "static: $app.$DOMAIN updated"
done

# ---------------- 3. landing (production only) ----------------
if [[ -n $LANDING_PM2 ]]; then
  new=/var/www/.landing.$DOMAIN.new
  rm -rf "$new"
  mkdir -p "$new"
  rsync -a "$WORK/landing/" "$new/"
  shopt -s nullglob
  for f in "$LANDING_DIR"/.env*; do cp -a "$f" "$new/"; done   # NEXT_PUBLIC_* values live on the server
  shopt -u nullglob
  log "landing: building in a staging folder (the live site keeps running)"
  (cd "$new" && npm ci --no-audit --no-fund && npm run build) || { rm -rf "$new"; die "landing build failed (live site unchanged)"; }
  mv "$LANDING_DIR" "$BACKUP/landing"
  mv "$new" "$LANDING_DIR"
  pm2 reload "$LANDING_PM2"
  if ! wait_healthy "http://127.0.0.1:$LANDING_PORT/" 60; then
    log "landing: ROLLING BACK"
    rm -rf "$LANDING_DIR"
    mv "$BACKUP/landing" "$LANDING_DIR"
    pm2 reload "$LANDING_PM2" || true
    if wait_healthy "http://127.0.0.1:$LANDING_PORT/" 60; then
      log "landing: previous version is back and healthy"
    else
      log "!!! LANDING IS DOWN: the previous version did not come back healthy either. Check: pm2 logs $LANDING_PM2"
    fi
    die "landing did not become healthy (rolled back)"
  fi
  log "landing: healthy"
fi

# ---------------- 4. tidy up ----------------
rm -f "$BUNDLE"
ls -1dt /var/backups/billsettle/"$ENVIRONMENT"/*/ 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -rf
pm2 save >/dev/null 2>&1 || true
log "$ENVIRONMENT ${SHA:0:7}: done. Previous version kept in $BACKUP"
