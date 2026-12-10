#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/var/www/milk"
REPO_URL="https://github.com/1Himanshu-Jangid/milk.git"

echo "=== 1. Updating packages & installing Nginx + Git + Curl ==="
sudo apt-get update -y
sudo apt-get install -y curl git nginx

if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/v//' | cut -d. -f1)" -lt 20 ]; then
  echo "=== 2. Installing Node.js 20 ==="
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

if ! command -v pm2 >/dev/null 2>&1; then
  echo "=== 3. Installing PM2 process manager ==="
  sudo npm install -g pm2
fi

echo "=== 4. Cloning or updating repository ==="
if [ -d "$APP_DIR/.git" ]; then
  cd "$APP_DIR"
  git pull origin main
else
  sudo mkdir -p "$APP_DIR"
  sudo chown -R "$USER:$USER" "$APP_DIR"
  git clone "$REPO_URL" "$APP_DIR"
  cd "$APP_DIR"
fi

echo "=== 5. Installing dependencies & building frontend ==="
npm ci
npm run build

echo "=== 6. Starting 24x7 app with PM2 ==="
pm2 start ecosystem.config.cjs --update-env || pm2 restart milk-khata --update-env
pm2 save

echo "=== 7. Configuring Nginx reverse proxy ==="
sudo cp "$APP_DIR/deploy/nginx.conf" /etc/nginx/sites-available/milk-khata
sudo ln -sf /etc/nginx/sites-available/milk-khata /etc/nginx/sites-enabled/milk-khata
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx
sudo systemctl enable nginx

echo ""
echo "Done! Your app is running locally via Nginx on port 80."
echo "Next:"
echo "  1) Run the startup command printed by: pm2 startup"
echo "  2) Allow ports 80 and 443 in your VPS firewall (e.g. sudo ufw allow 'Nginx Full')"
echo "  3) Optional HTTPS for a domain: sudo apt install -y certbot python3-certbot-nginx && sudo certbot --nginx -d yourdomain.com"
