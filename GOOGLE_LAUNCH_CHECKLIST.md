# AI Vanguard — Vercel Deploy, Google Indexing & White-Label Fulfillment Checklist

## 1. Wire Up Your Live Business Details (2 Minutes)
Open `src/config/offer.js` and update the clearly marked `TODO` fields:
- `brand.domain` — your live Vercel or custom domain (also update the URL in `index.html`, `public/robots.txt`, and `public/sitemap.xml`)
- `payments.primaryCheckoutUrl` — your live Gumroad or Lemon Squeezy $200 checkout URL (and set `isCheckoutPlaceholder: false`)
- `payments.wise` & `payments.skrill` — your real Wise USD ACH details and Skrill email
- `contact.email` & `contact.whatsappNumber` — your active inbox & WhatsApp number
- `demo.loomEmbedUrl` — your 60-second Loom embed URL (`https://www.loom.com/embed/...`) once recorded

## 2. Deploy to Vercel ($0/Month)
1. Push this repo to GitHub (or run `npx vercel --prod` from this directory).
2. Import the repository in [Vercel](https://vercel.com/new) — Vite is auto-detected, and `vercel.json` already configures SPA routing for `/app` and `/demo`.
3. Connect your custom domain (optional) in **Vercel Project → Settings → Domains**.

## 3. Put It on Google (Google Search Console — 2 Minutes)
1. Go to [Google Search Console](https://search.google.com/search-console) and click **Add Property → URL prefix** with your live URL (`https://aivanguardd.com`).
2. Choose **HTML tag** verification, copy the `<meta name="google-site-verification" content="..." />` tag, and paste it into `index.html` (replacing the commented line), then redeploy.
3. Click **Verify** in Google Search Console.
4. In the left sidebar, open **Sitemaps**, enter `sitemap.xml`, and click **Submit**.
5. Use **URL Inspection** on `/` and `/app` and click **Request Indexing** so Google crawls your storefront and JSON-LD `$200` service schema right away.

## 4. Fulfill a $200 Paying Client Sprint in ~30 Minutes (White-Label Mode)
1. Clone or branch this repo for the client.
2. Open `src/config/client.js`:
   - Set `mode: 'client'`
   - Set `brandName`, `subtitle`, `logoInitials` (or `logoUrl`), and `primaryAccent`
   - Optional: place their latest CSV at `public/client-data.csv` and set `preloadedCsvUrl: '/client-data.csv'`
   - Optional: pin `defaults` (primary metric, date column, categories)
3. Deploy the client's copy to their private Vercel project — `/` now boots directly into their white-label dashboard with zero AI Vanguard storefront chrome.
