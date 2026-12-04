/**
 * AI Vanguard — Centralized Storefront, Dual-Service GBP (£) Pricing & Payment Configuration
 * Single source of truth for Service 01 (CSV Sprint) and Service 02 (AI Vanguard Trades).
 */
const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
const WEB3FORMS_KEY = String(env.VITE_WEB3FORMS_KEY || '').trim();
const TALLY_FORM_URL = String(env.VITE_TALLY_FORM_URL || '').trim();
const CARD_CHECKOUT_URL = String(env.VITE_CARD_CHECKOUT_URL || '').trim();

export const OFFER_CONFIG = {
  brand: {
    name: 'AI Vanguard',
    tagline: '48-Hour CSV Dashboards & 24/7 AI Trade Receptionists',
    domain: 'https://aivanguardd.com',
    location: 'Serving UK, Europe & Worldwide',
    founderName: 'Samukeliso Mayabane',
    founderLocation: 'Gaborone, Botswana',
    founderAttribution:
      'Built by Samukeliso Mayabane — Gaborone, Botswana · Serving clients globally',
    currency: 'GBP',
    currencySymbol: '£',
  },

  // Service 01: 48-Hour CSV-to-Dashboard Sprint (£160 Flat)
  offer: {
    id: 'csv',
    title: '48-Hour CSV-to-Dashboard Sprint',
    shortTitle: 'CSV-to-Dashboard Sprint',
    priceGbp: 160,
    priceFormatted: '£160',
    currency: 'GBP',
    turnaround: '48 Hours',
    previewTurnaround: '24 hours',
    badge: 'Service 01 · 48-Hour Delivery · £160 Flat',
    skrillRef: 'AIV-SPRINT-160',
    headline: 'Turn Raw CSVs into a Live Executive Dashboard in 48 Hours',
    subheadline:
      'Send raw sales logs, grant ledgers, or finance exports. Receive a branded, interactive web dashboard on Vercel with £0/month database fees and 100% browser-local privacy.',
    guarantee:
      'Zero monthly hosting or database subscriptions. If your dashboard is not live and shareable within 48 hours of receiving your CSV, you do not pay.',
    deliverables: [
      'Custom-branded web dashboard deployed on a private Vercel URL',
      'Automated ingestion mapped to your CSV schema for one-click refreshes',
      '4 executive KPI cards + 3+ interactive ECharts visualizations with zoom and cross-filtering',
      'Real-time search, date-range, and multi-category cross-filtering',
      'One-click 2x Retina PNG snapshots, vector Print-to-PDF, and filtered CSV export',
      '100% client-side execution — your rows never leave your browser',
    ],
  },

  // Service 02: AI Vanguard Trades — Website + 24/7 AI Customer Receptionist
  trades: {
    id: 'trades',
    title: 'AI Vanguard Trades — Website + 24/7 AI Receptionist',
    shortTitle: 'Trades Website + 24/7 AI Receptionist',
    currency: 'GBP',
    badge: 'Service 02 · UK & Europe Trades · From £149/mo',
    audience: 'Plumbing & Heating · Electrical · Roofing & HVAC · £8k–£400k/yr turnover',
    studioTemplateCount: 150,
    setupPromo: '£0 setup promo',
    headline: 'Stop losing £300–£1,200 trade jobs to missed calls while on the tools.',
    subheadline:
      'We launch a high-trust trade website plus a 24/7 Web & WhatsApp AI Receptionist that answers enquiries in under 4 seconds, checks postcodes, triages emergencies, and captures jobs automatically.',
    guarantee:
      '£0 setup promo on launch. Customize your exact trade site across 150 live templates before paying a penny — no 12-month agency lock-in.',
    tiers: {
      starter: {
        id: 'starter',
        name: 'Starter',
        label: 'Starter · £149/mo',
        priceGbp: 149,
        priceFormatted: '£149',
        billingCycle: '/mo',
        setupNote: '£0 setup promo',
        skrillRef: 'AIV-TRD-149',
        summary:
          'Live custom trade website + 24/7 Web & WhatsApp AI Receptionist + Missed-Job Lead Capture for sole traders & local crews.',
        features: [
          'Live custom-branded trade website (built from our 150-template Vision Studio)',
          '24/7 Web & WhatsApp AI Customer Receptionist trained on your services',
          'Emergency vs standard triage, postcode verification & £ guide pricing',
          'Missed-job lead capture routed instantly to your phone & inbox',
          '£0 setup promo · Managed hosting, SSL & speed optimization included',
          'Flexible monthly GBP billing · No 12-month lock-in',
        ],
      },
      growth: {
        id: 'growth',
        name: 'Growth',
        label: 'Growth · £249/mo',
        priceGbp: 249,
        priceFormatted: '£249',
        billingCycle: '/mo',
        setupNote: '£0 setup promo',
        badge: 'Most Popular',
        skrillRef: 'AIV-TRD-249',
        summary:
          'Everything in Starter plus automated calendar booking, WhatsApp voice-note replies, and automated Google Review boosting.',
        features: [
          'Everything in Starter (£149/mo)',
          'Automated Calendar Booking — books confirmed callout slots directly into your diary',
          'WhatsApp Voice-Note Transcription & AI Replies for hands-free on-site quoting',
          'Automated Google Review Booster after every completed job',
          'Multi-van / multi-trade routing & seasonal service promo banners',
          'Monthly booked-job & missed-call recovery report in GBP (£)',
        ],
      },
    },
    featuredPreviews: [
      {
        slug: 'manchester-boiler-plumbing',
        name: 'Manchester Boiler & Heating Ltd',
        trade: 'Plumbing & Heating',
        city: 'Manchester, UK',
        accreditation: 'Gas Safe · 24/7 Emergency',
        avgJob: '£380 avg callout',
        templateId: 'tpl-001',
        summary: 'Emergency boiler breakdown triage, M1–M25 postcode check & instant £ callout quoting.',
      },
      {
        slug: 'dublin-spark-electrical',
        name: 'Dublin Spark Electrical Ltd',
        trade: 'Electrical Services',
        city: 'Dublin, IE',
        accreditation: 'Safe Electric · EV & Rewires',
        avgJob: '£340 avg job',
        templateId: 'tpl-016',
        summary: 'Consumer unit faults, EV charger quoting & automated safety inspection slot booking.',
      },
      {
        slug: 'bristol-apex-roofing',
        name: 'Bristol Apex Roofing',
        trade: 'Roofing & Guttering',
        city: 'Bristol, UK',
        accreditation: 'NFRC · Storm Leak Response',
        avgJob: '£680 avg repair',
        templateId: 'tpl-024',
        summary: 'Storm damage photo intake, flat roof & ridge tile estimates across BS1–BS20.',
      },
    ],
  },

  // Active Cross-Border & UK/EU Payment Channels (GBP £)
  payments: {
    currency: 'GBP',
    // Primary: Bank Transfer & Formal GBP Invoice
    invoice: {
      enabled: true,
      label: 'Bank Transfer & Formal GBP Invoice',
      channels: 'UK Faster Payments · SEPA / International Wire (SWIFT) · Standing Order',
      note: 'To keep banking details private and matched to your entity, formal itemized GBP (£) invoices with UK/International bank transfer instructions are sent directly once you submit your request.',
      referencePrefix: 'AIV-SPRINT',
    },

    // Secondary: Direct Instant Wallet (Skrill in GBP)
    skrill: {
      enabled: true,
      label: 'Skrill Quick Transfer',
      email: 'samukeliso.mayabane@gmail.com',
      referencePrefix: 'AIV-SPRINT',
      refs: {
        csv: 'AIV-SPRINT-160',
        starter: 'AIV-TRD-149',
        growth: 'AIV-TRD-249',
      },
    },

    cardCheckout: {
      enabled: Boolean(CARD_CHECKOUT_URL),
      name: 'Card / PayPal Checkout',
      url: CARD_CHECKOUT_URL,
    },
  },

  // Optional Zero-Cost Lead Capture Endpoints (activated automatically via Vite env vars)
  leadCapture: {
    web3formsKey: WEB3FORMS_KEY,
    web3formsEndpoint: 'https://api.web3forms.com/submit',
    web3formsEnabled: Boolean(WEB3FORMS_KEY),
    tallyFormUrl: TALLY_FORM_URL,
    tallyEnabled: Boolean(TALLY_FORM_URL),
    datasetTypes: [
      'E-Commerce / Shopify Sales',
      'Finance / P&L / Invoices',
      'NGO / Grant Ledger',
      'Agency / Client Reporting',
      'Operations / Inventory',
      'Other CSV Export',
    ],
  },

  // Contact & Free Preview Lead Capture
  contact: {
    email: 'samukeliso.mayabane@gmail.com',
    whatsappNumber: '26775911908',
    whatsappDisplay: '+267 7591 1908',
  },

  // Optional 60-Second Walkthrough Video
  demo: {
    loomEmbedUrl: '',
    loomWatchUrl: '',
    caption: 'Watch a spreadsheet parse into an interactive executive report in under 60 seconds.',
  },

  // Google Search Console
  google: {
    verificationFile: 'google47ae96e4e8bddf85.html',
  },

  faqs: [
    {
      q: 'Why is the CSV-to-Dashboard Sprint £160 flat with £0/month hosting?',
      a: 'Traditional BI tools charge per-seat monthly licenses and require managed cloud databases. Because AI Vanguard delivers static, browser-local web dashboards deployed on Vercel, your CSV rows stay inside your browser and recurring hosting stays at £0/month.',
    },
    {
      q: 'How does the AI Vanguard Trades Website + 24/7 AI Receptionist work?',
      a: 'We build and host your trade website (customized from our 150-Template Vision Studio) and embed a 24/7 Web & WhatsApp AI Receptionist trained on your services, postcodes, and guide prices. When a homeowner messages while you are on a job, the AI qualifies urgency, captures their details, and either alerts your phone (Starter £149/mo) or books directly into your calendar (Growth £249/mo).',
    },
    {
      q: 'Can I customize my trade website vision before paying?',
      a: 'Yes. Open our 150-Template Vision Studio (/studio) to switch between 15 trade verticals and 10 design styles, enter your business name, city, and services, test the live AI Receptionist, and submit your build brief — or request a free custom preview within 24 hours.',
    },
    {
      q: 'Where does my CSV data go? Is it safe for sensitive financial or donor records?',
      a: 'Your files never touch a third-party server or paid database. Parsing, aggregation, and charting run 100% locally inside your browser (with optional IndexedDB persistence). Clearing a session takes one click.',
    },
    {
      q: 'Which payment methods do you accept in GBP (£)?',
      a: 'All pricing is in British Pounds (GBP £). Pay via UK Faster Payments, SEPA / International Bank Wire, or monthly Standing Order on a formal itemized GBP invoice (primary), or send an instant GBP transfer via Skrill to samukeliso.mayabane@gmail.com.',
    },
    {
      q: 'Can I preview either service before committing?',
      a: 'Yes. For Service 01, drop any CSV into the Live Engine (/app) right now or request a free 3-chart executive preview. For Service 02, test our live UK trade previews, use the 150-Template Vision Studio (/studio), or request a custom trade preview built for your company.',
    },
  ],
};
