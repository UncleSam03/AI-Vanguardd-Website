import Dexie from 'dexie';

function resolveMonitorBaseUrl() {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_MONITOR_API_URL) {
    return import.meta.env.VITE_MONITOR_API_URL;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:4310/api';
    }
    return '/api';
  }
  return 'http://localhost:4310/api';
}

const DEFAULT_BASE_URL = resolveMonitorBaseUrl();

const STUDIO_LS_KEY = 'aiv_studio_submissions';
const PASSCODE_LS_KEY = 'aiv_ops_passcode';
const FETCH_TIMEOUT_MS = 3500;

export function getOpsPasscode() {
  try {
    return localStorage.getItem(PASSCODE_LS_KEY) || '';
  } catch {
    return '';
  }
}

export function setOpsPasscode(code) {
  try {
    const clean = String(code || '').trim();
    if (clean) {
      localStorage.setItem(PASSCODE_LS_KEY, clean);
    } else {
      localStorage.removeItem(PASSCODE_LS_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export const SKRILL_ACCOUNT_EMAIL = 'samukeliso.mayabane@gmail.com';

// --- Offline Seed Dataset (mirrors server/data/store.json for static Vercel mode) ---
const SEED_DATA = {
  leads: [
    {
      id: 'lead-manchester-boiler',
      slug: 'manchester-boiler-plumbing',
      businessName: 'Manchester Boiler & Heating Ltd',
      trade: 'Plumbing & Heating',
      sicCode: '43220',
      city: 'Manchester',
      country: 'UK',
      postcodeArea: 'M1–M30',
      entityType: 'corporate_ltd',
      companyNumber: '11842910',
      estimatedAnnualGbp: 215000,
      revenueBand: '£8k–£400k',
      inTargetBand: true,
      gapScore: 92,
      gapBadge: 'No Website',
      gapReasons: ['no_website', 'no_booking_widget', 'no_ai_receptionist'],
      website: null,
      facebookHandle: 'manchesterboilerheating',
      instagramHandle: 'mcrboilerltd',
      phone: '+44 161 496 0421',
      whatsapp: '447700900421',
      email: 'office@manchesterboiler.co.uk',
      reviewCount: 48,
      rating: 4.9,
      templateId: 'tpl-001',
      previewUrl: '/sites/manchester-boiler-plumbing',
      previewLive: true,
      stage: 'outreach_sent',
      notes: 'Gas Safe registered; strong Facebook reviews but zero website or after-hours booking capture.',
      createdAt: '2026-04-28T09:12:00.000Z',
      updatedAt: '2026-05-01T08:22:00.000Z',
    },
    {
      id: 'lead-dublin-spark',
      slug: 'dublin-spark-electrical',
      businessName: 'Dublin Spark Electrical Ltd',
      trade: 'Electrical Services',
      sicCode: '43210',
      city: 'Dublin',
      country: 'IE',
      postcodeArea: 'D01–D24',
      entityType: 'corporate_ltd',
      companyNumber: 'IE-649102',
      estimatedAnnualGbp: 184000,
      revenueBand: '£8k–£400k',
      inTargetBand: true,
      gapScore: 84,
      gapBadge: 'Broken Site',
      gapReasons: ['broken_or_http_only', 'no_booking_widget', 'no_ai_receptionist'],
      website: 'http://dublinspark-old.ie',
      facebookHandle: 'dublinsparkelectrical',
      instagramHandle: 'dublinsparkie',
      phone: '+353 1 654 2210',
      whatsapp: '353870002210',
      email: 'bookings@dublinspark.ie',
      reviewCount: 62,
      rating: 4.8,
      templateId: 'tpl-024',
      previewUrl: '/sites/dublin-spark-electrical',
      previewLive: true,
      stage: 'replied',
      notes: 'Safe Electric registered; legacy HTTP-only site throws SSL warning. Interested in Growth tier.',
      createdAt: '2026-04-28T09:14:00.000Z',
      updatedAt: '2026-05-01T07:55:00.000Z',
    },
    {
      id: 'lead-bristol-apex',
      slug: 'bristol-apex-roofing',
      businessName: 'Bristol Apex Roofing',
      trade: 'Roofing & Guttering',
      sicCode: '43910',
      city: 'Bristol',
      country: 'UK',
      postcodeArea: 'BS1–BS16',
      entityType: 'sole_trader',
      companyNumber: null,
      estimatedAnnualGbp: 96000,
      revenueBand: '£8k–£400k',
      inTargetBand: true,
      gapScore: 88,
      gapBadge: 'No Website',
      gapReasons: ['facebook_only', 'no_booking_widget', 'no_ai_receptionist'],
      website: null,
      facebookHandle: 'bristolapexroofing',
      instagramHandle: 'apexroofingbristol',
      phone: '+44 117 496 0882',
      whatsapp: '447700900882',
      email: null,
      reviewCount: 31,
      rating: 4.9,
      templateId: 'tpl-031',
      previewUrl: '/sites/bristol-apex-roofing',
      previewLive: true,
      stage: 'preview_ready',
      notes: 'Sole trader — strict PECR HITL social outreach only. Runs purely off Facebook page.',
      createdAt: '2026-04-29T11:20:00.000Z',
      updatedAt: '2026-05-01T08:18:00.000Z',
    },
    {
      id: 'lead-leeds-rapid',
      slug: 'leeds-rapid-plumbing',
      businessName: 'Leeds Rapid Plumbing',
      trade: 'Plumbing & Heating',
      sicCode: '43220',
      city: 'Leeds',
      country: 'UK',
      postcodeArea: 'LS1–LS19',
      entityType: 'sole_trader',
      companyNumber: null,
      estimatedAnnualGbp: 64000,
      revenueBand: '£8k–£400k',
      inTargetBand: true,
      gapScore: 95,
      gapBadge: 'No Website',
      gapReasons: ['no_website', 'no_booking_widget', 'no_ai_receptionist'],
      website: null,
      facebookHandle: 'leedsrapidplumbing',
      instagramHandle: 'leedsrapidplumb',
      phone: '+44 113 496 0319',
      whatsapp: '447700900319',
      email: null,
      reviewCount: 19,
      rating: 4.7,
      templateId: 'tpl-003',
      previewUrl: '/sites/leeds-rapid-plumbing',
      previewLive: false,
      stage: 'qualified',
      notes: 'High emergency callout volume in LS postcodes; PECR sole trader (social HITL only).',
      createdAt: '2026-04-30T14:05:00.000Z',
      updatedAt: '2026-05-01T08:15:00.000Z',
    },
    {
      id: 'lead-birmingham-coolair',
      slug: 'birmingham-coolair-hvac',
      businessName: 'Birmingham CoolAir HVAC Ltd',
      trade: 'HVAC & Air Conditioning',
      sicCode: '43221',
      city: 'Birmingham',
      country: 'UK',
      postcodeArea: 'B1–B45',
      entityType: 'corporate_ltd',
      companyNumber: '12409871',
      estimatedAnnualGbp: 342000,
      revenueBand: '£8k–£400k',
      inTargetBand: true,
      gapScore: 76,
      gapBadge: 'No AI Agent',
      gapReasons: ['no_booking_widget', 'no_ai_receptionist'],
      website: 'https://coolairbirmingham.co.uk',
      facebookHandle: 'birminghamcoolair',
      instagramHandle: 'coolairhvacuk',
      phone: '+44 121 496 0945',
      whatsapp: '447700900945',
      email: 'enquiries@coolairbirmingham.co.uk',
      reviewCount: 84,
      rating: 4.9,
      templateId: 'tpl-042',
      previewUrl: '/sites/birmingham-coolair-hvac',
      previewLive: true,
      stage: 'booked',
      notes: 'F-Gas certified team (4 vans). Active Growth £249/mo standing order live.',
      createdAt: '2026-04-22T10:00:00.000Z',
      updatedAt: '2026-04-30T16:40:00.000Z',
    },
  ],
  outbox: [
    {
      id: 'out-manchester-boiler',
      leadId: 'lead-manchester-boiler',
      slug: 'manchester-boiler-plumbing',
      businessName: 'Manchester Boiler & Heating Ltd',
      city: 'Manchester',
      trade: 'Plumbing & Heating',
      entityType: 'corporate_ltd',
      status: 'sent',
      preferredChannel: 'b2bEmail',
      previewUrl: 'https://aivanguardd.com/sites/manchester-boiler-plumbing',
      studioUrl: 'https://aivanguardd.com/studio?slug=manchester-boiler-plumbing',
      facebookDm:
        'Hi team at Manchester Boiler & Heating — noticed your great local reviews across M1–M30 but no live site catching missed emergency boiler calls. We mocked up a free working preview with a 24/7 AI quote receptionist here: https://aivanguardd.com/sites/manchester-boiler-plumbing (or tweak it in 2 mins: https://aivanguardd.com/studio?slug=manchester-boiler-plumbing). Starter is £149/mo with £0 setup — happy to leave it with you or take it down.',
      instagramDm:
        'Afternoon Manchester Boiler & Heating — built a quick no-obligation preview site + 24/7 boiler callout AI receptionist for your M1–M30 patch: https://aivanguardd.com/sites/manchester-boiler-plumbing.',
      whatsappMsg:
        'Hi Manchester Boiler & Heating, we put together a live demo website + 24/7 WhatsApp/web AI receptionist for your Manchester patch: https://aivanguardd.com/sites/manchester-boiler-plumbing (£149/mo, £0 setup). Reply STOP to opt out.',
      b2bEmail: {
        to: 'office@manchesterboiler.co.uk',
        subject: 'Built a free website + 24/7 boiler callout preview for Manchester Boiler & Heating Ltd',
        body: "Hi Manchester Boiler & Heating Ltd team,\n\nWe spotted your strong local reputation across Manchester (M1–M30) and built a working preview site with a 24/7 AI customer receptionist:\n- Live Preview: https://aivanguardd.com/sites/manchester-boiler-plumbing\n- Customise in Vision Studio: https://aivanguardd.com/studio?slug=manchester-boiler-plumbing\n\nStarter is £149/mo (£0 setup) or £249/mo Growth. UK Bank Transfer or Skrill.\n\n---\nUK GDPR Art. 14 Notice: Corporate contact sourced from public UK Companies House listings (PECR corporate subscriber). Reply 'STOP' to opt out permanently.",
      },
      emailBlockedReason: null,
      gdprFooter:
        'UK GDPR Art. 14 Notice: Sourced from public UK Companies House / business listings (PECR corporate subscriber). Reply STOP to opt out permanently.',
      deepLinks: {
        facebook: 'https://m.me/manchesterboilerheating',
        instagram: 'https://ig.me/m/mcrboilerltd',
        whatsapp:
          'https://wa.me/447700900421?text=Hi%20Manchester%20Boiler%20%26%20Heating%2C%20we%20built%20a%20free%20preview%20site%20%2B%2024%2F7%20AI%20receptionist%3A%20https%3A%2F%2Faivanguardd.com%2Fsites%2Fmanchester-boiler-plumbing',
        mailto:
          'mailto:office@manchesterboiler.co.uk?subject=Free%20website%20%2B%2024%2F7%20AI%20preview%20for%20Manchester%20Boiler%20%26%20Heating%20Ltd',
      },
      followUps: [
        { day: 0, label: 'Initial Preview Drop', status: 'sent' },
        { day: 3, label: 'Missed-Call Value Nudge', status: 'scheduled' },
        { day: 7, label: 'Archive Preview Notice', status: 'pending' },
      ],
      sentAt: '2026-04-30T10:15:00.000Z',
      updatedAt: '2026-04-30T10:15:00.000Z',
    },
    {
      id: 'out-dublin-spark',
      leadId: 'lead-dublin-spark',
      slug: 'dublin-spark-electrical',
      businessName: 'Dublin Spark Electrical Ltd',
      city: 'Dublin',
      trade: 'Electrical Services',
      entityType: 'corporate_ltd',
      status: 'replied',
      preferredChannel: 'b2bEmail',
      previewUrl: 'https://aivanguardd.com/sites/dublin-spark-electrical',
      studioUrl: 'https://aivanguardd.com/studio?slug=dublin-spark-electrical',
      facebookDm:
        'Hi Dublin Spark Electrical — saw your old site is throwing a browser security warning. We put together a clean replacement preview with a 24/7 AI quote assistant: https://aivanguardd.com/sites/dublin-spark-electrical.',
      instagramDm:
        'Hey Dublin Spark team — mocked up a fast new site + 24/7 AI fault-callout receptionist: https://aivanguardd.com/sites/dublin-spark-electrical.',
      whatsappMsg:
        'Hi Dublin Spark Electrical, built a fresh HTTPS preview + 24/7 AI booking receptionist for Dublin callouts: https://aivanguardd.com/sites/dublin-spark-electrical. Reply STOP if not relevant.',
      b2bEmail: {
        to: 'bookings@dublinspark.ie',
        subject: 'Quick upgrade preview for Dublin Spark Electrical Ltd (fixes mobile SSL warning)',
        body: "Hi Dublin Spark Electrical Ltd team,\n\nWe noticed your current web address shows an unsecured HTTP warning on mobile. Here's a clean replacement preview + 24/7 AI customer receptionist:\n- Live Preview: https://aivanguardd.com/sites/dublin-spark-electrical\n- Vision Studio: https://aivanguardd.com/studio?slug=dublin-spark-electrical\n\nStarts at £149/mo (£0 setup) or £249/mo Growth.\n\n---\nEU/UK GDPR Art. 14 Notice: Corporate contact sourced from public directory listings. Reply 'STOP' for immediate suppression.",
      },
      emailBlockedReason: null,
      gdprFooter: 'GDPR Art. 14 Notice: Corporate contact sourced from public directory listings. Reply STOP to opt out.',
      deepLinks: {
        facebook: 'https://m.me/dublinsparkelectrical',
        instagram: 'https://ig.me/m/dublinsparkie',
        whatsapp:
          'https://wa.me/353870002210?text=Hi%20Dublin%20Spark%20Electrical%2C%20built%20a%20fresh%20HTTPS%20preview%3A%20https%3A%2F%2Faivanguardd.com%2Fsites%2Fdublin-spark-electrical',
        mailto:
          'mailto:bookings@dublinspark.ie?subject=Upgrade%20preview%20for%20Dublin%20Spark%20Electrical%20Ltd',
      },
      followUps: [
        { day: 0, label: 'Initial Preview Drop', status: 'sent' },
        { day: 3, label: 'Reply Received — Studio Brief Submitted', status: 'completed' },
      ],
      sentAt: '2026-04-29T13:40:00.000Z',
      updatedAt: '2026-05-01T07:55:00.000Z',
    },
    {
      id: 'out-bristol-apex',
      leadId: 'lead-bristol-apex',
      slug: 'bristol-apex-roofing',
      businessName: 'Bristol Apex Roofing',
      city: 'Bristol',
      trade: 'Roofing & Guttering',
      entityType: 'sole_trader',
      status: 'queued',
      preferredChannel: 'facebookDm',
      previewUrl: 'https://aivanguardd.com/sites/bristol-apex-roofing',
      studioUrl: 'https://aivanguardd.com/studio?slug=bristol-apex-roofing',
      facebookDm:
        'Hi Bristol Apex Roofing — cracking photos of your slate repairs around BS1–BS16. We mocked up a quick website + 24/7 AI storm-leak quote assistant so you do not miss enquiries on the roof: https://aivanguardd.com/sites/bristol-apex-roofing. Edit it yourself here: https://aivanguardd.com/studio?slug=bristol-apex-roofing.',
      instagramDm:
        'Hi Bristol Apex Roofing — built a free preview website + 24/7 roof quote AI assistant for your BS patch: https://aivanguardd.com/sites/bristol-apex-roofing.',
      whatsappMsg:
        'Hi Bristol Apex Roofing, put together a free demo site + 24/7 AI receptionist for storm-leak enquiries: https://aivanguardd.com/sites/bristol-apex-roofing (£149/mo, £0 setup). Reply STOP anytime.',
      b2bEmail: null,
      emailBlockedReason: 'PECR_SOLE_TRADER_PROTECTION',
      gdprFooter:
        'PECR Sole Trader Guardrail: Automated cold email is disabled. Human-in-the-loop social DM only with immediate opt-out respected.',
      deepLinks: {
        facebook: 'https://m.me/bristolapexroofing',
        instagram: 'https://ig.me/m/apexroofingbristol',
        whatsapp:
          'https://wa.me/447700900882?text=Hi%20Bristol%20Apex%20Roofing%2C%20built%20a%20free%20preview%20site%3A%20https%3A%2F%2Faivanguardd.com%2Fsites%2Fbristol-apex-roofing',
        mailto: null,
      },
      followUps: [
        { day: 0, label: 'HITL Facebook DM Preview', status: 'queued' },
        { day: 3, label: 'WhatsApp Follow-up', status: 'pending' },
        { day: 7, label: 'Final Archive Note', status: 'pending' },
      ],
      sentAt: null,
      updatedAt: '2026-05-01T08:22:00.000Z',
    },
    {
      id: 'out-leeds-rapid',
      leadId: 'lead-leeds-rapid',
      slug: 'leeds-rapid-plumbing',
      businessName: 'Leeds Rapid Plumbing',
      city: 'Leeds',
      trade: 'Plumbing & Heating',
      entityType: 'sole_trader',
      status: 'queued',
      preferredChannel: 'whatsappMsg',
      previewUrl: 'https://aivanguardd.com/sites/leeds-rapid-plumbing',
      studioUrl: 'https://aivanguardd.com/studio?slug=leeds-rapid-plumbing',
      facebookDm:
        'Hi Leeds Rapid Plumbing — built a 2-minute preview showing how a 24/7 AI receptionist can capture missed burst-pipe calls in LS1–LS19: https://aivanguardd.com/studio?slug=leeds-rapid-plumbing. £149/mo, £0 setup.',
      instagramDm:
        'Hey Leeds Rapid Plumbing — put together a quick trade website + 24/7 AI receptionist demo for LS1–LS19 callouts: https://aivanguardd.com/studio?slug=leeds-rapid-plumbing.',
      whatsappMsg:
        'Hi Leeds Rapid Plumbing, we put together a live preview of a trade site + 24/7 AI receptionist for Leeds callouts: https://aivanguardd.com/studio?slug=leeds-rapid-plumbing. Reply STOP if not of interest.',
      b2bEmail: null,
      emailBlockedReason: 'PECR_SOLE_TRADER_PROTECTION',
      gdprFooter: 'PECR Sole Trader Guardrail: Automated cold email is disabled. Human-in-the-loop social DM only.',
      deepLinks: {
        facebook: 'https://m.me/leedsrapidplumbing',
        instagram: 'https://ig.me/m/leedsrapidplumb',
        whatsapp:
          'https://wa.me/447700900319?text=Hi%20Leeds%20Rapid%20Plumbing%2C%20here%27s%20a%20free%20preview%20site%3A%20https%3A%2F%2Faivanguardd.com%2Fstudio%3Fslug%3Dleeds-rapid-plumbing',
        mailto: null,
      },
      followUps: [
        { day: 0, label: 'HITL WhatsApp / FB Drop', status: 'queued' },
        { day: 3, label: 'Studio Customise Nudge', status: 'pending' },
      ],
      sentAt: null,
      updatedAt: '2026-05-01T08:22:00.000Z',
    },
    {
      id: 'out-birmingham-coolair',
      leadId: 'lead-birmingham-coolair',
      slug: 'birmingham-coolair-hvac',
      businessName: 'Birmingham CoolAir HVAC Ltd',
      city: 'Birmingham',
      trade: 'HVAC & Air Conditioning',
      entityType: 'corporate_ltd',
      status: 'booked',
      preferredChannel: 'b2bEmail',
      previewUrl: 'https://aivanguardd.com/sites/birmingham-coolair-hvac',
      studioUrl: 'https://aivanguardd.com/studio?slug=birmingham-coolair-hvac',
      facebookDm: 'Thanks for onboarding with AI Vanguard Growth (£249/mo)!',
      instagramDm: 'Thanks for onboarding with AI Vanguard Growth (£249/mo)!',
      whatsappMsg: 'Hi Birmingham CoolAir HVAC team — your 24/7 AI HVAC booking receptionist is live!',
      b2bEmail: {
        to: 'enquiries@coolairbirmingham.co.uk',
        subject: '24/7 AI HVAC receptionist demo for Birmingham CoolAir HVAC Ltd',
        body: 'Hi Birmingham CoolAir HVAC Ltd team,\n\nYour Growth £249/mo deployment is live.\n\n---\nUK GDPR Art. 14 Notice: Corporate subscriber. Reply STOP to opt out.',
      },
      emailBlockedReason: null,
      gdprFooter: 'UK GDPR Art. 14 Notice: Corporate subscriber. Opt-out honoured immediately.',
      deepLinks: {
        facebook: 'https://m.me/birminghamcoolair',
        instagram: 'https://ig.me/m/coolairhvacuk',
        whatsapp: 'https://wa.me/447700900945',
        mailto: 'mailto:enquiries@coolairbirmingham.co.uk',
      },
      followUps: [
        { day: 0, label: 'Initial Preview Drop', status: 'sent' },
        { day: 2, label: 'Booked & Paid £249/mo', status: 'completed' },
      ],
      sentAt: '2026-04-24T09:00:00.000Z',
      updatedAt: '2026-04-28T15:30:00.000Z',
    },
  ],
  suppression: [
    {
      id: 'sup-example-01',
      businessName: 'Midlands Heritage Glazing Ltd',
      slug: 'midlands-heritage-glazing',
      email: 'info@midlandsheritageglazing.co.uk',
      reason: 'Replied STOP via email — permanent PECR/GDPR suppression',
      source: 'inbound_reply',
      createdAt: '2026-04-27T16:12:00.000Z',
    },
  ],
  submissions: [
    {
      id: 'SUB-2026-0104',
      templateId: 'tpl-001',
      templateName: 'Emergency Rapid-Response · Plumbing & Heating',
      businessName: 'Manchester Boiler & Heating Ltd',
      slug: 'manchester-boiler-plumbing',
      trade: 'Plumbing & Heating',
      city: 'Manchester',
      postcodeArea: 'M1–M30',
      ownerName: 'Dave Gallagher',
      contactEmail: 'office@manchesterboiler.co.uk',
      whatsapp: '+44 7700 900421',
      plan: 'starter',
      monthlyGbp: 149,
      status: 'building',
      customNote:
        'Highlight Gas Safe Reg #619204 in hero, add Worcester Bosch & Vaillant badges, and quote £85 emergency callout fee in AI receptionist.',
      customizations: {
        accentColor: '#0F766E',
        showEmergencyBanner: true,
        emergencyFeeGbp: 85,
        services: [
          'Emergency Boiler Breakdown (£85 callout)',
          'Annual Boiler Service (£75)',
          'Combi Boiler Installation (from £1,850)',
          'Landlord CP12 Gas Safety Certificate (£65)',
        ],
      },
      aiConfig: {
        tone: 'Direct, reassuring northern UK tradesman',
        hours: '24/7 Emergency · Mon–Sat 07:30–19:00 Standard',
        whatsappHandoff: true,
      },
      createdAt: '2026-04-30T17:42:00.000Z',
      updatedAt: '2026-05-01T08:10:00.000Z',
    },
    {
      id: 'SUB-2026-0105',
      templateId: 'tpl-024',
      templateName: 'Dark Industrial Precision · Electrical Services',
      businessName: 'Dublin Spark Electrical Ltd',
      slug: 'dublin-spark-electrical',
      trade: 'Electrical Services',
      city: 'Dublin',
      postcodeArea: 'D01–D24',
      ownerName: 'Ciarán Byrne',
      contactEmail: 'bookings@dublinspark.ie',
      whatsapp: '+353 87 000 2210',
      plan: 'growth',
      monthlyGbp: 249,
      status: 'reviewing',
      customNote:
        'Need EV home charger quote flow (Zappi / Ohme), fuseboard upgrades, and automated Google Calendar slot booking for 3 electricians.',
      customizations: {
        accentColor: '#0F766E',
        showEmergencyBanner: true,
        emergencyFeeGbp: 95,
        services: [
          '24/7 Emergency Fault Finding (£95 callout)',
          'EV Home Charger Installation (from £890)',
          'Consumer Unit / Fuseboard Upgrade (from £650)',
          'Periodic Inspection & Safe Electric Cert (£180)',
        ],
      },
      aiConfig: {
        tone: 'Friendly, clear, safety-first Dublin electrician',
        hours: '24/7 Emergency · Mon–Fri 08:00–18:00',
        whatsappHandoff: true,
      },
      createdAt: '2026-05-01T07:50:00.000Z',
      updatedAt: '2026-05-01T07:55:00.000Z',
    },
  ],
  invoices: [
    {
      id: 'inv-trd-0101',
      invoiceNumber: 'AIV-TRD-2026-0101',
      service: 'trades',
      plan: 'growth',
      description:
        'AI Vanguard Trades — Growth Plan (Live Website + 24/7 AI Receptionist + Calendar Booking + Voice Notes)',
      clientName: 'Birmingham CoolAir HVAC Ltd',
      clientEmail: 'enquiries@coolairbirmingham.co.uk',
      amountGbp: 249,
      currency: 'GBP',
      recurring: true,
      billingCycle: 'monthly',
      paymentMethod: 'bank_transfer',
      bankDetails: {
        accountName: 'AI Vanguard',
        reference: 'AIV-TRD-2026-0101',
        rail: 'UK Faster Payments / Standing Order',
      },
      skrillEmail: SKRILL_ACCOUNT_EMAIL,
      skrillRef: 'AIV-TRD-249',
      status: 'paid',
      standingOrderActive: true,
      issuedAt: '2026-04-28T15:00:00.000Z',
      dueAt: '2026-05-05T15:00:00.000Z',
      paidAt: '2026-04-28T16:10:00.000Z',
      nextRenewalDate: '2026-05-28',
      notes: 'Monthly UK Bank Standing Order confirmed.',
    },
    {
      id: 'inv-trd-0102',
      invoiceNumber: 'AIV-TRD-2026-0102',
      service: 'trades',
      plan: 'starter',
      description:
        'AI Vanguard Trades — Starter Plan (Live Trade Website + 24/7 Web & WhatsApp AI Receptionist, £0 Setup Promo)',
      clientName: 'Manchester Boiler & Heating Ltd',
      clientEmail: 'office@manchesterboiler.co.uk',
      amountGbp: 149,
      currency: 'GBP',
      recurring: true,
      billingCycle: 'monthly',
      paymentMethod: 'bank_transfer',
      bankDetails: {
        accountName: 'AI Vanguard',
        reference: 'AIV-TRD-2026-0102',
        rail: 'UK Faster Payments / Standing Order',
      },
      skrillEmail: SKRILL_ACCOUNT_EMAIL,
      skrillRef: 'AIV-TRD-149',
      status: 'sent',
      standingOrderActive: false,
      issuedAt: '2026-05-01T08:05:00.000Z',
      dueAt: '2026-05-08T08:05:00.000Z',
      paidAt: null,
      nextRenewalDate: '2026-06-01',
      notes: 'Issued from Vision Studio build brief SUB-2026-0104 (tpl-001).',
    },
    {
      id: 'inv-csv-0042',
      invoiceNumber: 'AIV-CSV-2026-0042',
      service: 'csv',
      plan: 'sprint',
      description:
        '48-Hour CSV-to-Dashboard Sprint — Executive ECharts Analytics Deployment (£0/mo Static Hosting)',
      clientName: 'Northgate Timber Supply Ltd',
      clientEmail: 'finance@northgatetimber.co.uk',
      amountGbp: 160,
      currency: 'GBP',
      recurring: false,
      billingCycle: 'one-off',
      paymentMethod: 'skrill',
      bankDetails: {
        accountName: 'AI Vanguard',
        reference: 'AIV-CSV-2026-0042',
        rail: 'UK Faster Payments / BACS',
      },
      skrillEmail: SKRILL_ACCOUNT_EMAIL,
      skrillRef: 'AIV-SPRINT-160',
      status: 'paid',
      standingOrderActive: false,
      issuedAt: '2026-04-25T11:00:00.000Z',
      dueAt: '2026-04-27T11:00:00.000Z',
      paidAt: '2026-04-25T12:45:00.000Z',
      nextRenewalDate: null,
      notes: 'Settled via Skrill Quick Transfer (ref AIV-SPRINT-160).',
    },
  ],
  events: [
    {
      id: 'evt-001',
      type: 'sync',
      source: 'monitor-client',
      severity: 'info',
      message: 'Local Browser Mode seeded with 5 UK/IE trade leads, 2 studio briefs, and 3 GBP invoices.',
      timestamp: '2026-05-01T08:30:00.000Z',
    },
    {
      id: 'evt-002',
      type: 'studio_submission',
      source: 'vision-studio',
      severity: 'success',
      message: 'Received Vision Studio brief SUB-2026-0105 from Dublin Spark Electrical Ltd (tpl-024 · £249/mo).',
      timestamp: '2026-05-01T07:50:00.000Z',
    },
    {
      id: 'evt-003',
      type: 'compliance',
      source: 'outreach-drafter',
      severity: 'warning',
      message: 'PECR guardrail active: blocked automated email drafts for 2 sole traders — routed to HITL social DM.',
      timestamp: '2026-05-01T08:22:00.000Z',
    },
    {
      id: 'evt-004',
      type: 'payment',
      source: 'billing',
      severity: 'success',
      message: 'Payment confirmed: £249.00 GBP Standing Order from Birmingham CoolAir HVAC Ltd (AIV-TRD-2026-0101).',
      timestamp: '2026-04-28T16:10:00.000Z',
    },
  ],
};

// --- IndexedDB (Dexie) Store for Seamless Static/Offline Fallback ---
const opsDb = new Dexie('AIVanguardOpsDB');
opsDb.version(1).stores({
  leads: 'id, slug, stage',
  outbox: 'id, slug, status',
  suppression: 'id, slug, email',
  submissions: 'id, status',
  invoices: 'id, invoiceNumber, status',
  events: 'id, timestamp',
  meta: 'key',
});

let seededPromise = null;
let currentMode = 'local'; // 'live' | 'local'

function makeLocalId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeStr(val) {
  return String(val || '').trim().toLowerCase();
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

async function ensureLocalSeeded() {
  if (!seededPromise) {
    seededPromise = (async () => {
      try {
        const seededFlag = await opsDb.meta.get('seeded_v1');
        if (!seededFlag) {
          await opsDb.transaction(
            'rw',
            opsDb.leads,
            opsDb.outbox,
            opsDb.suppression,
            opsDb.submissions,
            opsDb.invoices,
            opsDb.events,
            opsDb.meta,
            async () => {
              await opsDb.leads.bulkPut(SEED_DATA.leads);
              await opsDb.outbox.bulkPut(SEED_DATA.outbox);
              await opsDb.suppression.bulkPut(SEED_DATA.suppression);
              await opsDb.submissions.bulkPut(SEED_DATA.submissions);
              await opsDb.invoices.bulkPut(SEED_DATA.invoices);
              await opsDb.events.bulkPut(SEED_DATA.events);
              await opsDb.meta.put({
                key: 'seeded_v1',
                seededAt: new Date().toISOString(),
                lastSyncAt: new Date().toISOString(),
                lastAgentRuns: {
                  'leads-fixture': '2026-05-01T08:15:00.000Z',
                  previews: '2026-05-01T08:18:00.000Z',
                  outreach: '2026-05-01T08:22:00.000Z',
                },
              });
            }
          );
        }
      } catch (err) {
        console.warn('[monitorClient] IndexedDB init warning:', err?.message || err);
      }
    })();
  }
  return seededPromise;
}

function readLocalStorageStudioSubmissions() {
  try {
    const raw = localStorage.getItem(STUDIO_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : [];
    return arr.map((item, idx) => {
      const plan = item.plan === 'growth' ? 'growth' : 'starter';
      const businessName = item.businessName || item.business?.name || `Studio Brief #${idx + 1}`;
      return {
        id: item.id || item.receiptId || `SUB-LS-${idx + 1}`,
        templateId: item.templateId || 'tpl-001',
        templateName: item.templateName || item.templateId || 'Vision Studio Template',
        businessName,
        slug: item.slug || slugify(businessName),
        trade: item.trade || item.category || 'Trades & Local Services',
        city: item.city || 'UK',
        postcodeArea: item.postcodeArea || '',
        ownerName: item.ownerName || item.contactName || '',
        contactEmail: item.contactEmail || item.email || '',
        whatsapp: item.whatsapp || item.phone || '',
        plan,
        monthlyGbp: Number(item.monthlyGbp || (plan === 'growth' ? 249 : 149)),
        status: item.status || 'new',
        customNote: item.customNote || item.notes || '',
        customizations: item.customizations || {},
        aiConfig: item.aiConfig || {},
        source: 'localStorage',
        createdAt: item.createdAt || item.submittedAt || new Date().toISOString(),
        updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

function mergeStudioSubmissions(baseList) {
  const lsItems = readLocalStorageStudioSubmissions();
  if (lsItems.length === 0) return baseList;
  const seen = new Set(baseList.map((s) => s.id));
  const merged = [...baseList];
  for (const item of lsItems) {
    if (!seen.has(item.id)) {
      merged.unshift(item);
      seen.add(item.id);
    }
  }
  return merged.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

async function apiFetch(endpoint, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || FETCH_TIMEOUT_MS);
  try {
    const passcode = getOpsPasscode();
    const res = await fetch(`${DEFAULT_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(passcode ? { 'X-Ops-Passcode': passcode } : {}),
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.error === 'PASSCODE_REQUIRED') {
      currentMode = 'live';
      const authErr = new Error('PASSCODE_REQUIRED');
      authErr.status = 401;
      authErr.code = 'PASSCODE_REQUIRED';
      authErr.isAuthError = true;
      throw authErr;
    }
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    currentMode = 'live';
    return data;
  } catch (err) {
    if (err.isAuthError) {
      throw err;
    }
    if (err.name === 'AbortError' || err instanceof TypeError || /Failed to fetch|NetworkError/i.test(err.message)) {
      currentMode = 'local';
      const offlineErr = new Error('BACKEND_OFFLINE');
      offlineErr.isOffline = true;
      throw offlineErr;
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

async function computeLocalOverview() {
  await ensureLocalSeeded();
  const [leads, outbox, suppression, dbSubmissions, invoices] = await Promise.all([
    opsDb.leads.toArray(),
    opsDb.outbox.toArray(),
    opsDb.suppression.toArray(),
    opsDb.submissions.toArray(),
    opsDb.invoices.toArray(),
  ]);
  const submissions = mergeStudioSubmissions(dbSubmissions);

  const totalLeads = leads.length;
  const qualifiedLeads = leads.filter((l) => l.inTargetBand).length;
  const previewsLive = leads.filter((l) => l.previewLive).length;
  const outreachQueued = outbox.filter((o) => o.status === 'queued').length;
  const outreachSent = outbox.filter((o) =>
    ['sent', 'follow_up_1', 'follow_up_2', 'replied', 'booked'].includes(o.status)
  ).length;
  const outreachReplied = outbox.filter((o) => ['replied', 'booked'].includes(o.status)).length;
  const outreachBooked = outbox.filter((o) => o.status === 'booked').length;

  let collectedGbp = 0;
  let pendingGbp = 0;
  let overdueGbp = 0;
  let mrrGbp = 0;
  let activeStandingOrders = 0;

  const serviceBuckets = {
    trades: { service: 'trades', label: 'Trades Website + AI (£149–£249/mo)', collectedGbp: 0, pendingGbp: 0, count: 0 },
    csv: { service: 'csv', label: '48h CSV Sprint (£160 flat)', collectedGbp: 0, pendingGbp: 0, count: 0 },
  };

  for (const inv of invoices) {
    const amount = Number(inv.amountGbp || 0);
    const bucket = inv.service === 'csv' ? serviceBuckets.csv : serviceBuckets.trades;
    bucket.count += 1;
    if (inv.status === 'paid') {
      collectedGbp += amount;
      bucket.collectedGbp += amount;
      if (inv.recurring) {
        mrrGbp += amount;
        if (inv.standingOrderActive) activeStandingOrders += 1;
      }
    } else if (inv.status === 'overdue') {
      overdueGbp += amount;
      pendingGbp += amount;
      bucket.pendingGbp += amount;
    } else {
      pendingGbp += amount;
      bucket.pendingGbp += amount;
    }
  }

  const paidClients = new Set(
    invoices.filter((i) => i.status === 'paid').map((i) => normalizeStr(i.clientName))
  ).size;

  const funnelStages = [
    { stage: 'discovered', label: 'Discovered Leads', count: totalLeads },
    { stage: 'qualified', label: 'Qualified (£8k–£400k)', count: qualifiedLeads },
    { stage: 'preview_live', label: 'Previews Live', count: previewsLive },
    { stage: 'outreach_sent', label: 'Outreach Sent', count: outreachSent },
    { stage: 'engaged', label: 'Replied / Studio Brief', count: Math.max(outreachReplied, submissions.length) },
    { stage: 'paid', label: 'Paying Clients', count: paidClients },
  ];

  const monthNames = ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'];
  const baseMrr = Math.max(mrrGbp, 249);
  const pipelineBoost = Math.max(submissions.length * 149, 149);
  const monthlyForecast = monthNames.map((month, idx) => {
    const projectedTradesMrr = Math.round(baseMrr + idx * Math.round(pipelineBoost * 0.65));
    const projectedCsvGbp = idx === 0 ? serviceBuckets.csv.collectedGbp : 160 * (idx % 2 === 0 ? 2 : 1);
    return {
      month,
      tradesMrrGbp: projectedTradesMrr,
      csvSprintGbp: projectedCsvGbp,
      totalGbp: projectedTradesMrr + projectedCsvGbp,
    };
  });

  return {
    currency: 'GBP',
    symbol: '£',
    totalLeads,
    qualifiedLeads,
    previewsLive,
    outreachQueued,
    outreachSent,
    outreachReplied,
    outreachBooked,
    studioSubmissions: submissions.length,
    suppressedCount: suppression.length,
    collectedGbp,
    pendingGbp,
    overdueGbp,
    mrrGbp,
    projectedAnnualGbp: mrrGbp * 12,
    activeStandingOrders,
    funnelStages,
    revenueByService: [serviceBuckets.trades, serviceBuckets.csv],
    monthlyForecast,
    lastSyncAt: new Date().toISOString(),
  };
}

async function addLocalEvent({ type = 'telemetry', source = 'browser-ops', severity = 'info', message }) {
  await ensureLocalSeeded();
  const entry = {
    id: makeLocalId('evt'),
    type,
    source,
    severity,
    message,
    timestamp: new Date().toISOString(),
  };
  await opsDb.events.put(entry);
  return entry;
}

export function getMonitorMode() {
  return currentMode;
}

export function getMonitorBaseUrl() {
  return DEFAULT_BASE_URL;
}

export async function checkConnection() {
  try {
    const health = await apiFetch('/health', { timeoutMs: 1800 });
    currentMode = 'live';
    return { mode: 'live', baseUrl: DEFAULT_BASE_URL, health };
  } catch {
    currentMode = 'local';
    await ensureLocalSeeded();
    return { mode: 'local', baseUrl: DEFAULT_BASE_URL, health: null };
  }
}

export async function getOverview() {
  try {
    return await apiFetch('/overview');
  } catch (err) {
    if (!err.isOffline) throw err;
    return computeLocalOverview();
  }
}

export async function getServicesStatus() {
  try {
    return await apiFetch('/services/status', { timeoutMs: 3500 });
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const meta = (await opsDb.meta.get('seeded_v1')) || {};
    return {
      checkedAt: new Date().toISOString(),
      monitorApi: {
        name: 'Monitor API Server',
        online: false,
        port: 4310,
        uptimeSeconds: 0,
        detail: 'Offline — using Local Browser Mode (IndexedDB)',
      },
      receptionistBot: {
        name: 'Python AI Receptionist',
        url: 'http://localhost:8000/health',
        online: false,
        latencyMs: 0,
        detail: 'Start locally or connect backend :4310',
      },
      ollama: {
        name: 'Local Ollama LLM',
        url: 'http://localhost:11434/api/tags',
        online: false,
        latencyMs: 0,
        modelsCount: 0,
        models: [],
        detail: 'Unavailable in static browser mode',
      },
      llmKeys: {
        GEMINI_API_KEY: false,
        GROQ_API_KEY: false,
        OPENROUTER_API_KEY: false,
        HF_TOKEN: false,
        COMPANIES_HOUSE_API_KEY: false,
      },
      configuredProvidersCount: 0,
      lastAgentRuns: meta.lastAgentRuns || {},
    };
  }
}

export async function getLeads() {
  try {
    const res = await apiFetch('/leads');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    return opsDb.leads.toArray();
  }
}

export async function createLead(payload) {
  try {
    const res = await apiFetch('/leads', { method: 'POST', body: JSON.stringify(payload) });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const slug = payload.slug || slugify(payload.businessName);
    const estimatedAnnualGbp = Number(payload.estimatedAnnualGbp || 110000);
    const entityType = payload.entityType === 'corporate_ltd' ? 'corporate_ltd' : 'sole_trader';
    const item = {
      id: makeLocalId('lead'),
      slug,
      businessName: payload.businessName || 'New Trade Lead',
      trade: payload.trade || 'Plumbing & Heating',
      sicCode: payload.sicCode || '43220',
      city: payload.city || 'Manchester',
      country: payload.country || 'UK',
      postcodeArea: payload.postcodeArea || '',
      entityType,
      companyNumber: payload.companyNumber || null,
      estimatedAnnualGbp,
      revenueBand: estimatedAnnualGbp >= 8000 && estimatedAnnualGbp <= 400000 ? '£8k–£400k' : 'Outside Band',
      inTargetBand: estimatedAnnualGbp >= 8000 && estimatedAnnualGbp <= 400000,
      gapScore: Number(payload.gapScore || 85),
      gapBadge: payload.gapBadge || 'No Website',
      gapReasons: payload.gapReasons || ['no_website', 'no_ai_receptionist'],
      website: payload.website || null,
      phone: payload.phone || '',
      whatsapp: payload.whatsapp || '',
      email: entityType === 'corporate_ltd' ? payload.email || null : null,
      templateId: payload.templateId || 'tpl-001',
      previewUrl: `/sites/${slug}`,
      previewLive: false,
      stage: 'qualified',
      notes: payload.notes || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await opsDb.leads.put(item);
    await addLocalEvent({ type: 'lead', message: `Added lead ${item.businessName} (Local Browser Mode).` });
    return item;
  }
}

export async function updateLead(id, patch) {
  try {
    const res = await apiFetch(`/leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const existing = await opsDb.leads.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await opsDb.leads.put(updated);
    await addLocalEvent({ type: 'lead', message: `Updated ${updated.businessName} → ${updated.stage}.` });
    return updated;
  }
}

export async function getOutbox() {
  try {
    const res = await apiFetch('/outbox');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    return opsDb.outbox.toArray();
  }
}

export async function updateOutboxItem(id, patch) {
  try {
    const res = await apiFetch(`/outbox/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const existing = await opsDb.outbox.get(id);
    if (!existing) return null;
    const updated = {
      ...existing,
      ...patch,
      sentAt: patch.status === 'sent' && !existing.sentAt ? new Date().toISOString() : existing.sentAt,
      updatedAt: new Date().toISOString(),
    };
    await opsDb.outbox.put(updated);
    if (patch.status === 'opted_out') {
      await addSuppression({
        leadId: updated.leadId,
        slug: updated.slug,
        businessName: updated.businessName,
        email: updated.b2bEmail?.to || null,
        reason: 'Marked opted-out from HITL Outbox',
      });
    } else {
      await addLocalEvent({
        type: 'outreach',
        message: `Outbox [${updated.businessName}] → ${updated.status}.`,
      });
    }
    return updated;
  }
}

export async function getSuppression() {
  try {
    const res = await apiFetch('/suppression');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    return opsDb.suppression.toArray();
  }
}

export async function addSuppression(entry) {
  try {
    const res = await apiFetch('/suppression', {
      method: 'POST',
      body: JSON.stringify(entry),
    });
    return res;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const item = {
      id: makeLocalId('sup'),
      leadId: entry.leadId || null,
      slug: entry.slug || (entry.businessName ? slugify(entry.businessName) : null),
      businessName: entry.businessName || entry.email || entry.slug,
      email: entry.email || null,
      reason: entry.reason || 'GDPR/PECR Global Do-Not-Contact',
      source: 'browser_ops',
      createdAt: new Date().toISOString(),
    };
    await opsDb.suppression.put(item);

    // Auto-suppress matching outbox items in IndexedDB
    const outbox = await opsDb.outbox.toArray();
    let count = 0;
    for (const o of outbox) {
      const match =
        (item.slug && normalizeStr(o.slug) === normalizeStr(item.slug)) ||
        (item.email && normalizeStr(o.b2bEmail?.to) === normalizeStr(item.email)) ||
        (item.businessName && normalizeStr(o.businessName) === normalizeStr(item.businessName));
      if (match && o.status !== 'opted_out') {
        await opsDb.outbox.put({ ...o, status: 'opted_out', updatedAt: new Date().toISOString() });
        count += 1;
      }
    }
    await addLocalEvent({
      type: 'compliance',
      severity: 'warning',
      message: `Suppressed "${item.businessName}" (auto-opted-out ${count} outbox item(s)).`,
    });
    return { ok: true, item, suppressedOutboxCount: count };
  }
}

export async function removeSuppression(id) {
  try {
    return await apiFetch(`/suppression/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    await opsDb.suppression.delete(id);
    await addLocalEvent({ type: 'compliance', message: `Removed suppression entry ${id}.` });
    return { ok: true };
  }
}

export async function getSubmissions() {
  try {
    const res = await apiFetch('/submissions');
    return mergeStudioSubmissions(res.items || []);
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const items = await opsDb.submissions.toArray();
    return mergeStudioSubmissions(items);
  }
}

export async function updateSubmission(id, patch) {
  try {
    const res = await apiFetch(`/submissions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    let existing = await opsDb.submissions.get(id);
    if (!existing) {
      const lsMatch = readLocalStorageStudioSubmissions().find((s) => s.id === id);
      if (lsMatch) existing = lsMatch;
    }
    if (!existing) return null;
    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await opsDb.submissions.put(updated);
    await addLocalEvent({
      type: 'studio_submission',
      message: `Studio Brief ${updated.id} (${updated.businessName}) → ${updated.status}.`,
    });
    return updated;
  }
}

export async function getInvoices() {
  try {
    const res = await apiFetch('/invoices');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const list = await opsDb.invoices.toArray();
    return list.sort((a, b) => new Date(b.issuedAt || 0) - new Date(a.issuedAt || 0));
  }
}

export async function createInvoice(payload) {
  try {
    const res = await apiFetch('/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const service = payload.service === 'csv' ? 'csv' : 'trades';
    const plan = service === 'csv' ? 'sprint' : payload.plan === 'growth' ? 'growth' : 'starter';
    const existing = await opsDb.invoices.toArray();
    const prefix = service === 'csv' ? 'AIV-CSV' : 'AIV-TRD';
    const invoiceNumber =
      payload.invoiceNumber ||
      `${prefix}-${new Date().getFullYear()}-${String(existing.length + 105).padStart(4, '0')}`;
    const amountGbp = Number(payload.amountGbp || (service === 'csv' ? 160 : plan === 'growth' ? 249 : 149));
    const recurring = service === 'trades';
    const now = new Date();
    const invoice = {
      id: makeLocalId('inv'),
      invoiceNumber,
      service,
      plan,
      description:
        payload.description ||
        (service === 'csv'
          ? '48-Hour CSV-to-Dashboard Sprint — Executive ECharts Analytics Deployment'
          : plan === 'growth'
            ? 'AI Vanguard Trades — Growth Plan (£249/mo)'
            : 'AI Vanguard Trades — Starter Plan (£149/mo, £0 Setup Promo)'),
      clientName: payload.clientName || 'Trade Client Ltd',
      clientEmail: payload.clientEmail || '',
      amountGbp,
      currency: 'GBP',
      recurring,
      billingCycle: recurring ? 'monthly' : 'one-off',
      paymentMethod: payload.paymentMethod === 'skrill' ? 'skrill' : 'bank_transfer',
      bankDetails: {
        accountName: 'AI Vanguard',
        reference: invoiceNumber,
        rail: recurring ? 'UK Faster Payments / Standing Order' : 'UK Faster Payments / BACS',
      },
      skrillEmail: SKRILL_ACCOUNT_EMAIL,
      skrillRef: service === 'csv' ? 'AIV-SPRINT-160' : plan === 'growth' ? 'AIV-TRD-249' : 'AIV-TRD-149',
      status: payload.status || 'draft',
      standingOrderActive: Boolean(payload.standingOrderActive),
      issuedAt: now.toISOString(),
      dueAt: new Date(now.getTime() + 7 * 86400 * 1000).toISOString(),
      paidAt: payload.status === 'paid' ? now.toISOString() : null,
      nextRenewalDate: recurring ? new Date(now.getTime() + 30 * 86400 * 1000).toISOString().slice(0, 10) : null,
      notes: payload.notes || '',
    };
    await opsDb.invoices.put(invoice);
    await addLocalEvent({
      type: 'invoice',
      message: `Created GBP invoice ${invoice.invoiceNumber} (£${invoice.amountGbp}) for ${invoice.clientName}.`,
    });
    return invoice;
  }
}

export async function updateInvoice(id, patch) {
  try {
    const res = await apiFetch(`/invoices/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.item;
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const existing = await opsDb.invoices.get(id);
    if (!existing) return null;
    const updated = {
      ...existing,
      ...patch,
      paidAt: patch.status === 'paid' && !existing.paidAt ? new Date().toISOString() : existing.paidAt,
    };
    await opsDb.invoices.put(updated);
    await addLocalEvent({
      type: patch.status === 'paid' ? 'payment' : 'invoice',
      severity: patch.status === 'paid' ? 'success' : 'info',
      message: `Invoice ${updated.invoiceNumber} (£${updated.amountGbp}) → ${updated.status.toUpperCase()}.`,
    });
    return updated;
  }
}

export async function getEvents() {
  try {
    const res = await apiFetch('/events?limit=100');
    return res.items || [];
  } catch (err) {
    if (!err.isOffline) throw err;
    await ensureLocalSeeded();
    const list = await opsDb.events.toArray();
    return list.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)).slice(0, 100);
  }
}

export async function runAgentTask(task) {
  try {
    return await apiFetch('/agents/run', {
      method: 'POST',
      body: JSON.stringify({ task }),
      timeoutMs: 26000,
    });
  } catch (err) {
    if (!err.isOffline) throw err;
    await addLocalEvent({
      type: 'agent_run',
      severity: 'warning',
      message: `Task "${task}" requires local Monitor API (:4310). Start with: npm run ops:server`,
    });
    return {
      ok: false,
      offline: true,
      task,
      error: 'Local Browser Mode active — run `npm run ops:server` locally to execute Node.js CLI agents.',
    };
  }
}

export async function syncCliData() {
  try {
    return await apiFetch('/sync-files', { method: 'POST' });
  } catch (err) {
    if (!err.isOffline) throw err;
    const lsCount = readLocalStorageStudioSubmissions().length;
    await addLocalEvent({
      type: 'sync',
      severity: 'info',
      message: `Refreshed Local Browser Mode store (${lsCount} localStorage Vision Studio brief(s) merged).`,
    });
    return {
      ok: true,
      offline: true,
      message: `Refreshed browser store (${lsCount} local Studio briefs checked).`,
    };
  }
}

export async function exportBackupJson() {
  const [overview, leads, outbox, suppression, submissions, invoices, events] = await Promise.all([
    getOverview(),
    getLeads(),
    getOutbox(),
    getSuppression(),
    getSubmissions(),
    getInvoices(),
    getEvents(),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    mode: currentMode,
    currency: 'GBP',
    overview,
    leads,
    outbox,
    suppression,
    submissions,
    invoices,
    events,
  };
}
