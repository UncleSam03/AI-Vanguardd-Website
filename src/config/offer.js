/**
 * AI Vanguard — Centralized Storefront, Payment & Google SEO Configuration
 * Update these values in one place to wire up live links without editing components.
 */
export const OFFER_CONFIG = {
  brand: {
    name: 'AI Vanguard',
    tagline: 'Executive Data Dashboards in 48 Hours',
    domain: 'https://aivanguardd.com',
    location: 'Gaborone, Botswana — Serving Clients Worldwide',
    founderName: 'AI Vanguard Studio',
  },

  offer: {
    title: '48-Hour CSV-to-Dashboard Sprint',
    priceUsd: 200,
    priceFormatted: '$200',
    turnaround: '48 Hours',
    badge: '48-Hour Delivery · $200 Flat',
    headline: 'Turn Raw CSVs into a Live Executive Dashboard in 48 Hours',
    subheadline:
      'Send raw sales logs, grant ledgers, or finance exports. Receive a branded, interactive web dashboard on Vercel with $0/month database fees and client-side privacy.',
    guarantee:
      'Zero monthly hosting or database subscriptions. If your dashboard is not live and shareable within 48 hours of receiving your CSV, you do not pay.',
    deliverables: [
      'Custom-branded web dashboard deployed on a private Vercel URL',
      'Automated ingestion mapped to your CSV schema for one-click refreshes',
      '4 executive KPI cards + 3+ interactive executive visualizations with zoom and cross-filtering',
      'Real-time search, date-range, and multi-category cross-filtering',
      'One-click 2x Retina PNG snapshots, vector Print-to-PDF, and filtered CSV export',
      '100% client-side execution — your rows never leave your browser',
    ],
  },

  // Primary & Cross-Border Payment Channels (Botswana-ready, zero Stripe requirement)
  payments: {
    // Primary instant card / Apple Pay checkout (Gumroad or Lemon Squeezy)
    primaryCheckoutName: 'Gumroad / Card Checkout',
    primaryCheckoutUrl: 'https://gumroad.com/l/ai-vanguard-csv-sprint', // TODO: Replace with your live Gumroad or Lemon Squeezy product URL
    isCheckoutPlaceholder: true, // Set to false once your live checkout URL is added

    // Direct B2B US ACH / International Bank Transfer (Wise USD Account)
    wise: {
      enabled: true,
      label: 'Wise USD (Free US ACH / Wire)',
      accountHolder: 'AI Vanguard (TODO: Your Legal Name)',
      routingNumber: '026073150 (TODO: Your Wise USD Routing)',
      accountNumber: '8310000000 (TODO: Your Wise USD Account)',
      bankName: 'Community Federal Savings Bank (via Wise)',
      referencePrefix: 'AIV-SPRINT',
    },

    // Active Backup Wallet (Skrill)
    skrill: {
      enabled: true,
      label: 'Skrill Quick Transfer',
      email: 'payments@aivanguard.example.com', // TODO: Replace with your Skrill email
      referencePrefix: 'AIV-SPRINT',
    },
  },

  // Contact & Free 3-Chart Preview Lead Capture
  contact: {
    email: 'hello@aivanguardd.com', // TODO: Update if you use a different business email
    whatsappNumber: '26775911908',
    calendarUrl: '', // Optional: Add a Cal.com or Calendly link if you use one
    linkedinUrl: 'https://linkedin.com', // TODO: Your LinkedIn profile URL
    xUrl: 'https://x.com', // TODO: Your X (Twitter) profile URL
  },

  // 60-Second Loom Demo Video
  demo: {
    // Paste your Loom embed URL, e.g. "https://www.loom.com/embed/YOUR_VIDEO_ID"
    loomEmbedUrl: '', // TODO: Paste your 60-second Loom embed URL once recorded
    loomWatchUrl: '', // Optional direct Loom share link
    caption: 'Watch a 1,200-row spreadsheet parse into an interactive executive report in under 60 seconds.',
  },

  // Google Search Console & Analytics (update index.html meta tag too for static crawlers)
  google: {
    searchConsoleVerification: '', // TODO: Paste your GSC meta verification content token here AND in index.html
    ga4MeasurementId: '', // Optional: e.g. "G-XXXXXXXXXX"
  },

  faqs: [
    {
      q: 'Where does my CSV data go? Is it safe for sensitive financial or donor records?',
      a: 'Your files never touch a third-party server or paid cloud database. Parsing, aggregation, and charting run locally inside your browser (with optional IndexedDB persistence). Clearing a session takes one click.',
    },
    {
      q: 'Why is this a $200 flat fee with $0/month hosting?',
      a: 'Traditional BI platforms charge per-seat monthly licenses and require managed databases. Because AI Vanguard delivers static, client-side web dashboards deployed to Vercel, recurring hosting stays at $0.',
    },
    {
      q: 'Can I preview how my data will look before paying $200?',
      a: 'Drop any CSV into the live universal workspace right now for immediate charts, or request a free 3-chart executive preview by emailing a sample export — delivered within 12 hours.',
    },
    {
      q: 'How do I refresh the dashboard when I export a new CSV?',
      a: 'Drag and drop your updated CSV onto your private dashboard URL. Every KPI, filter, chart, and table row recalculates locally in under two seconds.',
    },
    {
      q: 'Which international payment methods do you accept?',
      a: 'Pay by card or Apple Pay via checkout (Gumroad / Lemon Squeezy), or pay via Wise USD domestic ACH transfer or Skrill with an itemized invoice.',
    },
  ],
};
