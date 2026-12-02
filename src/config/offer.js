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
    founderName: 'AI Vanguard',
  },

  offer: {
    title: '48-Hour CSV-to-Dashboard Sprint',
    priceUsd: 200,
    priceFormatted: '$200',
    turnaround: '48 Hours',
    previewTurnaround: '24 hours',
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

  // Active Cross-Border Payment Channels
  payments: {
    // Primary B2B & International Bank Transfer (shared privately on invoice)
    invoice: {
      enabled: true,
      label: 'Bank Transfer & Formal Invoice',
      channels: 'International Wire (SWIFT) · Local Bank Transfer',
      note: 'To keep banking details private and matched to your currency, itemized invoices and bank transfer instructions are sent directly once you request your sprint.',
      referencePrefix: 'AIV-SPRINT',
    },

    // Active Direct Instant Wallet (Skrill)
    skrill: {
      enabled: true,
      label: 'Skrill Quick Transfer',
      email: 'samukeliso.mayabane@gmail.com',
      referencePrefix: 'AIV-SPRINT',
    },

    // Optional future instant card checkout (enable once a live Gumroad / Lemon Squeezy link is ready)
    cardCheckout: {
      enabled: false,
      name: 'Card Checkout',
      url: '',
    },
  },

  // Contact & Free 3-Chart Preview Lead Capture
  contact: {
    email: 'samukeliso.mayabane@gmail.com',
    whatsappNumber: '26775911908',
    whatsappDisplay: '+267 7591 1908',
  },

  // Optional 60-Second Walkthrough Video (when empty, LandingPage renders the interactive Before & After proof)
  demo: {
    loomEmbedUrl: '',
    loomWatchUrl: '',
    caption: 'Watch a spreadsheet parse into an interactive executive report in under 60 seconds.',
  },

  // Google Search Console (HTML file verification lives at /public/google47ae96e4e8bddf85.html)
  google: {
    verificationFile: 'google47ae96e4e8bddf85.html',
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
      a: 'Drop any CSV into the live universal workspace right now for immediate charts, or request a free 3-chart executive preview by emailing or WhatsApping a sample export — delivered within 24 hours.',
    },
    {
      q: 'How do I refresh the dashboard when I export a new CSV?',
      a: 'Drag and drop your updated CSV onto your private dashboard URL. Every KPI, filter, chart, and table row recalculates locally in under two seconds.',
    },
    {
      q: 'Which international payment methods do you accept?',
      a: 'Pay via international wire (SWIFT) or local bank transfer on a formal itemized invoice (details sent directly upon booking), or send an instant transfer directly via Skrill.',
    },
  ],
};
