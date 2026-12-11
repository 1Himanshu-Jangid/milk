# Milk Khata — Daily Milk & Ghee Attendance

A mobile-first web app for managing daily **Cow Milk**, **Buffalo Milk**, and **Ghee** purchases with **Google Sign-In + Cloud Firestore** (game-style Gmail save) and 1-click WhatsApp monthly billing.

## Key Features
- **Game-Style Gmail Save:** Sign in with your Gmail (`Continue with Google`). All customers, daily entries, rates, and payments save permanently to **Cloud Firestore** under your Gmail account—sign in on any phone, even a year later, and resume right where you left off.
- **Zero-by-Default Calendar:** Every new date starts empty (`₹0`). If a customer skips 2–3 days, nothing is added or counted.
- **Day-by-Day Cross-Check & 1-Click WhatsApp Bill:** Inspect every day of the month in a table/calendar and open WhatsApp with the full itemized bill pre-typed.

## 1-Time Firebase Setup (100% Free Spark Plan)
1. Go to https://console.firebase.google.com and create a free project (Spark plan, no card required).
2. Open **Authentication → Sign-in method** → enable **Google**.
3. Under **Authentication → Settings → Authorized domains**, add your live domain (e.g., `rahul-swart-kappa.vercel.app`).
4. Open **Firestore Database → Create database** (Production mode) and publish the security rules from `deploy/firestore.rules`.
5. Register a **Web App (`</>`)** in Project Settings and add these 6 environment variables in **Vercel → Settings → Environment Variables** (or `.env.local` locally):
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
6. Redeploy in Vercel.
