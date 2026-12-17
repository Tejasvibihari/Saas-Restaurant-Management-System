# Deploying BillSettle

| Push to | Tests | Deploys | Sites | PM2 |
|---|---|---|---|---|
| `dev` | API + E2E | development | super/admin/customer/server.eatwana.in | `restaurant-api` (port 3004) |
| `main` | API + E2E | production | super/admin/customer/server.billsettle.tech + billsettle.tech | `billsettle-server` (3009), `billsettle-landing` (3008) |

## How it works
1. `.github/workflows/deploy.yml` runs the tests (`test.yml`). Nothing deploys if a test fails.
2. It builds super, admin and customer in GitHub Actions with that environment's URLs. You no longer edit the admin `.env` before a build.
3. It uploads one bundle to the VPS as the `deploy` user and runs `sudo /usr/local/bin/billsettle-deploy <env> <sha>`.
4. That script (`deploy/billsettle-deploy.sh`, owned by root) does the following:
   1. **API:** backs up the API code, installs the new code, runs `npm ci --omit=dev` and `pm2 reload`, then checks `/api/v1/health`. If the check fails, it puts the old code back.
   2. **Static sites:** builds each site in a new folder and swaps it in. The old folder is moved to the backup.
   3. **Landing (production only):** builds in a staging folder while the live site keeps running, swaps it in, then runs a health check. If the check fails, it puts the old site back.
   4. **Backups:** the last 5 deploys per environment are kept in `/var/backups/billsettle/<env>/` (root only).
5. GitHub then checks every site over HTTPS.

**Never touched by a deploy:** server `.env` files, `uploads/`, `ecosystem.config.cjs`, the landing `.env`, and every other site and PM2 app on the VPS.

## One-time setup

### On the VPS (as root)
```bash
# 1. A user that can only upload bundles and run the deploy script
adduser --disabled-password --gecos "" deploy
install -d -o deploy -g deploy -m 700 /home/deploy/.ssh /home/deploy/incoming

# 2. Install the scripts from the repo (they are not updated by the pipeline; repeat this when they change)
cd ~/Saas-Restaurant-Management-System && git pull
install -o root -g root -m 0755 deploy/billsettle-deploy.sh   /usr/local/bin/billsettle-deploy
install -o root -g root -m 0755 deploy/billsettle-rollback.sh /usr/local/bin/billsettle-rollback

# 3. Allow the deploy user to run that one script as root, nothing else
echo 'deploy ALL=(root) NOPASSWD: /usr/local/bin/billsettle-deploy' > /etc/sudoers.d/billsettle-deploy
chmod 440 /etc/sudoers.d/billsettle-deploy
visudo -cf /etc/sudoers.d/billsettle-deploy
```

### On your PC
```bash
ssh-keygen -t ed25519 -N "" -C "github-actions-billsettle" -f billsettle_deploy
ssh-keyscan -p 22 <VPS_IP>          # output = DEPLOY_KNOWN_HOSTS
```
Put the **public** key on the VPS, with `restrict`, which blocks port forwarding and interactive terminals:
```bash
echo "restrict $(cat billsettle_deploy.pub)" >> /home/deploy/.ssh/authorized_keys   # run on the VPS, paste the .pub content
chown deploy:deploy /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
```

### On GitHub (repo → Settings)
**Secrets and variables → Actions**

| Kind | Name | Value |
|---|---|---|
| Secret | `DEPLOY_HOST` | VPS IP or hostname |
| Secret | `DEPLOY_PORT` | SSH port (leave unset for 22) |
| Secret | `DEPLOY_SSH_KEY` | contents of the **private** key `billsettle_deploy` |
| Secret | `DEPLOY_KNOWN_HOSTS` | output of `ssh-keyscan` |
| Variable | `VITE_GOOGLE_CLIENT_ID` | the Google OAuth client id. It's public: it ships inside the admin app |

**Environments**
- **`production`:** set Deployment branches to `main` only. Optionally add yourself under Required reviewers to approve every production deploy.
- **`development`:** set Deployment branches to `dev` only.

Then delete `billsettle_deploy` (the private key) from your PC, or keep it in a password manager.

## Before the first deploy of the `fix-security` changes
These fixes need settings and one-off scripts that don't exist on the server yet.

1. **Encryption key:** add `SETTINGS_ENCRYPTION_KEY` to **both** server `.env` files, with a different value for each:
   ```bash
   openssl rand -hex 32
   ```
   Without it the API refuses to start. The deploy then rolls back automatically and the run fails.
2. **Separate secrets:** give production and dev different `JWT_SECRET` values (`openssl rand -hex 32`), and change `SUPER_ADMIN_SIGNUP_PIN`.
3. **One-off scripts:** after the deploy, run these in `/var/www/server.<domain>`. Each one is a dry run that only reports, until you add `-- --apply`:
   ```bash
   npm run migrate:staff-pins          # BUG-004: staff/managers with no PIN or the old default PIN
   npm run migrate:staff-pins -- --apply --out /root/pin-migration   # writes plain-text PINs: keep them out of /var/www
   npm run migrate:smtp-secrets        # BUG-014: then  -- --apply  to encrypt the saved SMTP password + scrub audit logs
   npm run report:duplicate-phones     # BUG-005: report only
   ```
   Send each owner their PIN file privately, then delete `/root/pin-migration`.
4. **Nginx:** stop serving dotfiles from the static sites. Add this to each static `server {}` block, then reload with `nginx -t && systemctl reload nginx`:
   ```nginx
   location ~ /\.(?!well-known) { deny all; }
   ```
5. **Nginx upload size:** nginx refuses bodies over 1 MB by default, before the API can answer with a readable error. One file sets the limit for every site on the VPS (done 2026-12-15; repeat on a new server). It matches the API's own 15 MB limit (`server/index.js`):
   ```bash
   echo 'client_max_body_size 15m;' > /etc/nginx/conf.d/upload-size.conf
   nginx -t && systemctl reload nginx
   ```

## Rollback
```bash
billsettle-rollback production                          # previous version
billsettle-rollback production 20261215-101500-3a7b991  # a specific backup (ls /var/backups/billsettle/production)
```
