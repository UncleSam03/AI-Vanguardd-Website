# AI Vanguard — Vercel Deploy, Google Indexing & White-Label Fulfillment Checklist

## 1. Live Business Details (Configured)
All storefront settings live in `src/config/offer.js`:
- **Domain:** `https://aivanguardd.com` (also synced in `index.html`, `public/robots.txt`, and `public/sitemap.xml`)
- **Offer:** `$200` USD flat · `48-Hour` turnaround · `24-hour` free 3-chart preview SLA
- **Payments:** Bank Transfer & Formal Invoice (sent directly on request) + Skrill (`samukeliso.mayabane@gmail.com`)
- **Contact:** `samukeliso.mayabane@gmail.com` & WhatsApp `+267 7591 1908`
- **Google Verification File:** `public/google47ae96e4e8bddf85.html` (exempted from SPA rewrites in `vercel.json`)

## 2. Deploy to Vercel ($0/Month)
1. Push this repo to GitHub (or run `npx vercel --prod` from this directory).
2. Import the repository in [Vercel](https://vercel.com/new) — Vite is auto-detected, and `vercel.json` already configures SPA routing for `/app` and `/demo`.
3. Connect `aivanguardd.com` in **Vercel Project → Settings → Domains**.

## 3. Verify & Index on Google Search Console
1. Confirm `https://aivanguardd.com/google47ae96e4e8bddf85.html` returns `google-site-verification: google47ae96e4e8bddf85.html`.
2. In [Google Search Console](https://search.google.com/search-console), click **Verify** on your HTML file property for `https://aivanguardd.com`.
3. In the left sidebar, open **Sitemaps**, enter `sitemap.xml`, and click **Submit**.
4. Use **URL Inspection** on `/` and `/app` and click **Request Indexing** so Google crawls your storefront and JSON-LD `$200` service schema right away.

## 4. Fulfill a $200 Paying Client Sprint in ~30 Minutes (White-Label Mode)
1. Clone or branch this repo for the client.
2. Open `src/config/client.js`:
   - Set `mode: 'client'`
   - Set `brandName`, `subtitle`, `logoInitials` (or `logoUrl`), and `primaryAccent`
   - Optional: place their latest CSV at `public/client-data.csv` and set `preloadedCsvUrl: '/client-data.csv'`
   - Optional: pin `defaults` (primary metric, date column, categories)
3. Deploy the client's copy to their private Vercel project — `/` now boots directly into their white-label dashboard with zero AI Vanguard storefront chrome.
