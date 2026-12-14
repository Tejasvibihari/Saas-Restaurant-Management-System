#!/usr/bin/env bash
# Puts back the version saved by the last (or a chosen) deploy. Run by hand as root:
#   billsettle-rollback production            # latest backup
#   billsettle-rollback production 20261215-101500-3a7b991
# Install: install -o root -g root -m 0755 deploy/billsettle-rollback.sh /usr/local/bin/billsettle-rollback
set -Eeuo pipefail
die() { echo "rollback: ERROR: $*" >&2; exit 1; }
[[ $EUID -eq 0 ]] || die "run as root"
ENVIRONMENT=${1:-}
[[ $ENVIRONMENT =~ ^(production|development)$ ]] || die "usage: billsettle-rollback <production|development> [backup-name]"

export PATH="/root/.nvm/versions/node/v24.19.0/bin:$PATH" PM2_HOME=/root/.pm2
case $ENVIRONMENT in
  production) DOMAIN=billsettle.tech; API_PM2=billsettle-server; LANDING_PM2=billsettle-landing; LANDING_DIR=/var/www/billsettle.tech ;;
  development) DOMAIN=eatwana.in; API_PM2=restaurant-api; LANDING_PM2="" ;;
esac
ROOT=/var/backups/billsettle/$ENVIRONMENT
if [[ -n ${2:-} ]]; then
  [[ $2 =~ ^[0-9]{8}-[0-9]{6}-[0-9a-f]{7}$ ]] || die "invalid backup name"
  BACKUP=$ROOT/$2
else
  BACKUP=$(ls -1dt "$ROOT"/*/ 2>/dev/null | head -1)
fi
[[ -d $BACKUP ]] || die "no backup found"
echo "rollback: restoring $BACKUP"

exec 9>/var/lock/billsettle-deploy.lock
flock -w 600 9 || die "a deploy is running"

API_DIR=/var/www/server.$DOMAIN
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
tar -xzf "$BACKUP/server.tgz" -C "$tmp"
rsync -a --delete --exclude=/node_modules/ --exclude=/uploads/ --exclude='/.env*' --exclude=/ecosystem.config.cjs "$tmp/" "$API_DIR/"
(cd "$API_DIR" && npm ci --omit=dev --no-audit --no-fund)
pm2 reload "$API_PM2"

for app in super admin customer; do
  [[ -d $BACKUP/$app ]] || continue
  rm -rf "/var/www/$app.$DOMAIN"
  cp -a "$BACKUP/$app" "/var/www/$app.$DOMAIN"
done
if [[ -n $LANDING_PM2 && -d $BACKUP/landing ]]; then
  rm -rf "$LANDING_DIR"
  cp -a "$BACKUP/landing" "$LANDING_DIR"
  pm2 reload "$LANDING_PM2"
fi
echo "rollback: done"
