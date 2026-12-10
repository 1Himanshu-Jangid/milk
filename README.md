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
