# Milk Khata — Daily Milk & Ghee Attendance

A mobile-first web app for managing daily **Cow Milk**, **Buffalo Milk**, and **Ghee** purchases with transparent customer attendance and 1-click WhatsApp monthly billing.

## Key Features
- **Zero-by-Default Calendar:** Every new date starts empty (`₹0`). If a customer skips 2–3 days, nothing is added or counted.
- **Daily Entry & Monthly Money:** Owner-managed Cow Milk, Buffalo Milk, and Ghee entries with day-by-day cross-check tables and 1-click WhatsApp bills.
- **Save to Gmail / Google Account:** Send backups to Gmail, download/restore `.json` backups, or connect a free Google Sheet in your Google Drive (`GOOGLE_SCRIPT_URL`) for automatic 24×7 cloud saving.

## Run Locally
```bash
npm install
npm run build
npm start
```
Open `http://localhost:3001`.

---

## Deploy 24×7 for Free on Vercel (Saved to Your Google Account)
1. Import `1Himanshu-Jangid/milk` into https://vercel.com/new (auto-detected via `vercel.json` and `api/index.js`).
2. **Option A — Auto-Save to Google Drive/Sheet (Same Gmail Account):**
   - Open https://sheets.new (signed into your Gmail) and create a blank sheet.
   - Go to **Extensions → Apps Script**, paste the code from `deploy/google-apps-script.js`, and click **Deploy → New deployment → Web app** (`Execute as: Me`, `Who has access: Anyone`).
   - Copy the Web App URL and add it in Vercel → **Settings → Environment Variables** as `GOOGLE_SCRIPT_URL`, then redeploy.
3. **Option B — Direct Email Backups to Gmail:**
   - Add `GMAIL_USER` (your Gmail) and `GMAIL_APP_PASSWORD` (16-char Google App Password) in Vercel Environment Variables so **Send Backup to Gmail** emails `.json` backups directly to your inbox.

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
