/**
 * 3 Built-in Realistic Sample CSV Datasets for 1-Click Instant Testing
 * (E-Commerce Sales, NGO Campaign Metrics, SaaS Revenue)
 */

const ECOMMERCE_CSV = `Order Date,Region,Channel,Product Category,Units Sold,Revenue,Gross Margin,Customer Segment
2026-09-02,North America,Organic Search,Smart Home,14,"$2,940.00",41.2%,Direct Consumer
2026-09-05,Europe,Paid Social,Audio Gear,22,"$4,180.00",38.5%,Direct Consumer
2026-09-08,North America,Email Campaign,Wearables,18,"$3,420.00",44.0%,Repeat Buyer
2026-09-11,Africa,Partner Referral,Smart Home,9,"$1,890.00",39.8%,Wholesale
2026-09-14,Asia Pacific,Paid Search,Accessories,45,"$1,575.00",52.1%,Direct Consumer
2026-09-17,Europe,Organic Search,Wearables,16,"$3,040.00",43.5%,Repeat Buyer
2026-09-20,North America,Paid Social,Audio Gear,29,"$5,510.00",37.9%,Direct Consumer
2026-09-23,Africa,Organic Search,Accessories,38,"$1,330.00",51.0%,Direct Consumer
2026-09-26,North America,Email Campaign,Smart Home,21,"$4,410.00",42.4%,Repeat Buyer
2026-09-29,Europe,Paid Search,Audio Gear,19,"$3,610.00",39.1%,Wholesale
2026-10-02,Asia Pacific,Partner Referral,Wearables,25,"$4,750.00",45.2%,Wholesale
2026-10-05,North America,Organic Search,Smart Home,31,"$6,510.00",42.8%,Repeat Buyer
2026-10-08,Europe,Email Campaign,Accessories,52,"$1,820.00",53.4%,Direct Consumer
2026-10-11,Africa,Paid Social,Wearables,14,"$2,660.00",43.0%,Direct Consumer
2026-10-14,North America,Paid Search,Audio Gear,34,"$6,460.00",38.2%,Direct Consumer
2026-10-17,Asia Pacific,Organic Search,Smart Home,23,"$4,830.00",41.6%,Repeat Buyer
2026-10-20,Europe,Partner Referral,Wearables,27,"$5,130.00",44.8%,Wholesale
2026-10-23,North America,Email Campaign,Audio Gear,36,"$6,840.00",40.1%,Repeat Buyer
2026-10-26,Africa,Organic Search,Smart Home,15,"$3,150.00",42.0%,Wholesale
2026-10-29,Europe,Paid Social,Wearables,30,"$5,700.00",43.7%,Direct Consumer
2026-11-01,North America,Organic Search,Smart Home,42,"$8,820.00",43.2%,Repeat Buyer
2026-11-04,Asia Pacific,Paid Search,Audio Gear,31,"$5,890.00",39.4%,Direct Consumer
2026-11-07,Europe,Email Campaign,Smart Home,28,"$5,880.00",42.5%,Repeat Buyer
2026-11-10,North America,Paid Social,Wearables,44,"$8,360.00",45.1%,Direct Consumer
2026-11-13,Africa,Partner Referral,Audio Gear,18,"$3,420.00",40.5%,Wholesale
2026-11-16,Europe,Organic Search,Accessories,64,"$2,240.00",54.0%,Repeat Buyer
2026-11-19,North America,Email Campaign,Smart Home,48,"$10,080.00",44.3%,Repeat Buyer
2026-11-22,Asia Pacific,Paid Social,Wearables,35,"$6,650.00",44.9%,Direct Consumer
2026-11-25,North America,Paid Search,Audio Gear,51,"$9,690.00",39.7%,Direct Consumer
2026-11-28,Europe,Organic Search,Smart Home,39,"$8,190.00",43.8%,Wholesale`;

const NGO_CSV = `Date,Program,District,Funding Source,Donations Raised,Beneficiaries Reached,Field Cost,Completion Rate
2026-07-05,Clean Water Boreholes,Central,Foundation Grant,"$18,500",1420,"$12,100",92%
2026-07-12,Girls STEM Bursaries,Gaborone,Corporate Sponsor,"$12,400",310,"$8,200",96%
2026-07-19,Mobile Health Clinics,Ngamiland,Individual Donors,"$9,800",890,"$7,400",88%
2026-07-26,Solar Microgrids,Kgalagadi,International Aid,"$24,000",1650,"$17,500",91%
2026-08-03,Clean Water Boreholes,Ghanzi,Individual Donors,"$11,200",760,"$8,100",89%
2026-08-10,School Nutrition Drive,Southern,Corporate Sponsor,"$14,600",2150,"$9,800",97%
2026-08-17,Girls STEM Bursaries,Francistown,Foundation Grant,"$16,200",420,"$10,400",95%
2026-08-24,Mobile Health Clinics,Central,International Aid,"$21,500",1940,"$14,900",90%
2026-09-02,Solar Microgrids,Ngamiland,Foundation Grant,"$28,400",2100,"$19,200",93%
2026-09-09,School Nutrition Drive,Gaborone,Individual Donors,"$10,900",1680,"$7,100",98%
2026-09-16,Clean Water Boreholes,Kgalagadi,International Aid,"$22,800",1590,"$15,400",91%
2026-09-23,Girls STEM Bursaries,Central,Corporate Sponsor,"$15,100",390,"$9,500",96%
2026-10-01,Mobile Health Clinics,Ghanzi,Foundation Grant,"$19,300",1720,"$13,100",89%
2026-10-08,Solar Microgrids,Southern,Corporate Sponsor,"$26,700",1880,"$18,100",94%
2026-10-15,School Nutrition Drive,Francistown,Individual Donors,"$13,400",2340,"$8,900",97%
2026-10-22,Clean Water Boreholes,Ngamiland,Foundation Grant,"$25,600",1810,"$16,800",92%
2026-11-02,Girls STEM Bursaries,Gaborone,International Aid,"$20,900",540,"$12,700",98%
2026-11-09,Mobile Health Clinics,Southern,Individual Donors,"$14,800",1290,"$9,600",91%
2026-11-16,Solar Microgrids,Central,Foundation Grant,"$31,200",2450,"$21,000",95%
2026-11-23,School Nutrition Drive,Gaborone,Corporate Sponsor,"$17,900",2890,"$11,200",99%`;

const SAAS_CSV = `Billing Date,Plan Tier,Acquisition Channel,Region,MRR,Active Seats,Net Retention,Support Tickets
2026-06-01,Growth,Inbound SEO,US & Canada,"$4,200",84,108%,12
2026-06-15,Enterprise,Outbound LinkedIn,Europe,"$9,500",190,118%,19
2026-06-28,Starter,Product Hunt,US & Canada,"$1,450",58,96%,24
2026-07-05,Growth,Partner Agency,UK,"$5,100",102,111%,14
2026-07-18,Enterprise,Outbound LinkedIn,US & Canada,"$12,000",240,122%,16
2026-07-29,Starter,Inbound SEO,APAC,"$1,800",72,98%,21
2026-08-06,Growth,Paid Search,Europe,"$5,850",117,112%,15
2026-08-19,Enterprise,Partner Agency,US & Canada,"$14,500",290,124%,18
2026-08-30,Starter,Inbound SEO,US & Canada,"$2,150",86,99%,20
2026-09-07,Growth,Outbound LinkedIn,UK,"$6,400",128,114%,11
2026-09-20,Enterprise,Inbound SEO,Europe,"$15,800",316,121%,17
2026-09-29,Starter,Paid Search,Africa & ME,"$1,650",66,101%,13
2026-10-06,Growth,Inbound SEO,US & Canada,"$7,900",158,116%,12
2026-10-19,Enterprise,Outbound LinkedIn,US & Canada,"$18,200",364,126%,21
2026-10-30,Starter,Partner Agency,APAC,"$2,400",96,102%,16
2026-11-05,Growth,Outbound LinkedIn,Europe,"$8,600",172,117%,14
2026-11-14,Enterprise,Inbound SEO,UK,"$19,500",390,125%,18
2026-11-22,Starter,Inbound SEO,US & Canada,"$2,950",118,103%,19
2026-11-28,Enterprise,Partner Agency,US & Canada,"$22,400",448,129%,15
2026-12-01,Growth,Paid Search,US & Canada,"$9,400",188,119%,11`;

export const SAMPLE_DATASETS = [
  {
    id: 'ecommerce',
    name: 'E-Commerce Sales',
    fileName: 'ecommerce_sales_q4_2026.csv',
    badge: 'Retail & DTC',
    description: '30 orders across regions, channels, categories, revenue & gross margins.',
    csv: ECOMMERCE_CSV,
  },
  {
    id: 'ngo',
    name: 'NGO Campaign Metrics',
    fileName: 'ngo_impact_campaigns_2026.csv',
    badge: 'Non-Profit & Grants',
    description: '20 field programs tracking donations raised, beneficiaries reached & costs.',
    csv: NGO_CSV,
  },
  {
    id: 'saas',
    name: 'SaaS Revenue',
    fileName: 'saas_mrr_metrics_2026.csv',
    badge: 'B2B Subscription',
    description: '20 billing cohorts covering MRR, plan tiers, active seats & net retention.',
    csv: SAAS_CSV,
  },
];
