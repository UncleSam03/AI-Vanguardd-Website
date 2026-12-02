/**
 * Reusable White-Label Client Mode Configuration
 *
 * HOW TO FULFILL A $200 48-HOUR CLIENT SPRINT IN ~30 MINUTES:
 * 1. Clone/branch this repo for your paying client.
 * 2. Change `mode` from 'storefront' to 'client'.
 * 3. Fill in the client's brandName, subtitle, logoInitials (or logoUrl), and accent color.
 * 4. Optional: drop their default CSV in `/public/client-data.csv` and set `preloadedCsvUrl: '/client-data.csv'`.
 * 5. Optional: pin their exact KPI columns & chart defaults below.
 * 6. Deploy to Vercel — `/` now boots straight into their private white-label dashboard with zero AI Vanguard storefront chrome!
 */
export const CLIENT_CONFIG = {
  // 'storefront' = AI Vanguard public sales page at `/` + live universal demo at `/app`
  // 'client'     = Dedicated white-label client dashboard directly at `/`
  mode: 'storefront',

  // Client Branding (used when mode === 'client')
  brandName: 'Acme Operations HQ',
  subtitle: 'Executive Performance Dashboard',
  logoInitials: 'AO',
  logoUrl: '', // Optional URL or `/client-logo.png`

  // Optional custom accent hex (applies to primary buttons/charts in client mode)
  primaryAccent: '#0f766e', // Deep institutional teal default
  secondaryAccent: '#1e40af', // Deep slate blue default

  // Optional preloaded CSV bundled in `/public/` (e.g. '/client-data.csv')
  preloadedCsvUrl: '',
  preloadedFileName: 'Executive_Report.csv',

  // Optional pinned column overrides (leave null for smart auto-detection)
  defaults: {
    dateColumn: null,
    primaryMetric: null,
    secondaryMetric: null,
    primaryCategory: null,
    secondaryCategory: null,
  },

  // Hide AI Vanguard upsell banner in paid client deployments
  hideAgencyBranding: true,
};
