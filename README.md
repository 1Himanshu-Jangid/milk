# Milk Khata — Daily Milk & Ghee Attendance

A mobile-first web app for managing daily **Cow Milk**, **Buffalo Milk**, and **Ghee** purchases with transparent customer attendance and 1-click WhatsApp monthly billing.

## Key Features
- **Zero-by-Default Calendar:** Every new date starts empty (`₹0`). If a customer skips 2–3 days, nothing is added or counted.
- **Customer "My Milk Card":** Customers open their private link (`/?card=<token>`) to log daily Milk (Cow/Buffalo) and Ghee purchases and view their live monthly total.
- **Owner Dashboard:** Confirm customer-logged entries in 1 tap, log entries on behalf of customers, track Cash/UPI payments, and send formatted monthly bills via WhatsApp.

## Run Locally
```bash
npm install
npm run build
npm start
```
Open `http://localhost:3001` (Demo Owner PIN: `1234`).

---

## Deploy 24×7 for Free on Vercel
1. Import `1Himanshu-Jangid/milk` into https://vercel.com/new (auto-detected via `vercel.json` and `api/index.js`).
2. For **permanent 24×7 storage**, open your Vercel project → **Storage → Marketplace → Upstash Redis** (free tier) and connect it to the project (this sets `KV_REST_API_URL` & `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`).

---

## Deploy 24×7 on a Linux VPS (Ubuntu / Debian)
Works on Oracle Cloud Always Free, DigitalOcean, Hostinger, AWS Lightsail, etc.

1. SSH into your Ubuntu/Debian VPS and run:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/1Himanshu-Jangid/milk/main/deploy/vps-setup.sh | bash
   ```
2. Enable auto-start on VPS reboot (run the `sudo env ...` command printed by):
   ```bash
   pm2 startup
   ```
3. Open port 80/443 in your VPS firewall (and cloud security group if using Oracle/AWS):
   ```bash
   sudo ufw allow 'Nginx Full'
   ```
4. *(Optional)* Add free HTTPS if you point a domain name to your VPS IP:
   ```bash
   sudo apt install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d yourdomain.com
   ```

### Updating Later
When you push changes to GitHub, SSH into the VPS and run:
```bash
cd /var/www/milk && git pull origin main && npm ci && npm run build && pm2 restart milk-khata
```

### Data Backup
All dairy data is stored in `/var/www/milk/data/db.json` (configurable via the `DATA_DIR` environment variable).
