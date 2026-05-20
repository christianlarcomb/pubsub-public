export const SIGN_IN_URL = '/login'
export const SIGN_UP_URL = '/register'
export const SOURCE_CODE_URL = process.env.REACT_APP_PROJECT_SOURCE_CODE_URL || 'https://github.com'

export const CONTACT_CHANNELS = [
  {
    id: 'general',
    label: 'General Inquiries',
    address: 'contact@pubsubllc.com',
    description: 'General questions about the platform, partnerships, or media.'
  },
  {
    id: 'early-access',
    label: 'Request Early Access',
    address: 'request-early-access@pubsubllc.com',
    description: 'Apply to join the beta and help pressure-test the platform.'
  },
  {
    id: 'help',
    label: 'Product Help',
    address: 'help@pubsubllc.com',
    description: 'Questions about account access, usage, or troubleshooting.'
  },
  {
    id: 'report',
    label: 'Safety Reports',
    address: 'report@pubsubllc.com',
    description: 'Report suspicious, harmful, or abusive platform behavior.'
  },
  {
    id: 'legal',
    label: 'Legal Inquiries',
    address: 'legal@pubsubllc.com',
    description: 'Contact the team about legal documents, trademarks, or policy.'
  }
]

const CREATOR_REVENUE_SHARE = 0.8
const MONTHLY_STREAM_HOURS_CAP = 720
const MONTHLY_WATCH_SECONDS_CAP = MONTHLY_STREAM_HOURS_CAP * 60 * 60
const getCreatorRatePerWS = monthlyCost =>
  Number(((monthlyCost * CREATOR_REVENUE_SHARE) / MONTHLY_WATCH_SECONDS_CAP).toFixed(12))

export const TIER_META = [
  {
    id: 'tier-1',
    label: 'Standard Pass',
    name: 'Standard',
    monthlyCost: 2,
    ratePerWS: getCreatorRatePerWS(2),
    summary: 'Accessible core platform access with a conservative quality bucket.',
    benefits: [
      'Standard Pass badge',
      'Chat / Groups access',
      'Create Groups and host Streams',
      '720 monthly stream-hours up to 1080p/60',
      '10h 1080p/60, 50h 720p/60, then 660h 480p/60',
      'Group/Stream views capped at 50'
    ]
  },
  {
    id: 'tier-2',
    label: 'Premium Pass',
    name: 'Premium',
    monthlyCost: 5,
    ratePerWS: getCreatorRatePerWS(5),
    summary: 'Front-loads creator/community tools while keeping the pass accessible.',
    benefits: [
      'Everything in Standard Pass',
      'Premium Pass badge',
      '720 monthly stream-hours up to 1440p/60',
      '10h 1440p/60, 70h 1080p/60, then 640h 480p/60',
      'Creator Dashboard',
      'Content Monetization',
      'Moderation Tools',
      'Group/Stream views capped at 10,000'
    ]
  },
  {
    id: 'tier-3',
    label: 'Pro Pass',
    name: 'Standard',
    monthlyCost: 10,
    ratePerWS: getCreatorRatePerWS(10),
    summary: 'Pro application features with the standard Pro quality allocation.',
    benefits: [
      'Everything in Premium Pass',
      'Pro Pass badge',
      '720 monthly stream-hours up to 2160p/60',
      '10h 2160p/60, 50h 1440p/60, 150h 1080p/60, then 510h 480p/60',
      'Full profile styling',
      'Upload Custom Emotes/Stickers',
      'Advanced Community Badges',
      'No Group/Stream view cap'
    ]
  },
  {
    id: 'tier-4',
    label: 'Pro Pass High',
    name: 'High',
    monthlyCost: 15,
    ratePerWS: getCreatorRatePerWS(15),
    summary: 'Same Pro application features with a larger premium quality allocation.',
    benefits: [
      'Everything in Pro Pass',
      '720 monthly stream-hours up to 2160p/60',
      '20h 2160p/60, 80h 1440p/60, 230h 1080p/60, then 390h 480p/60',
      'Same Pro application features',
      'No Group/Stream view cap'
    ]
  },
  {
    id: 'tier-5',
    label: 'Pro Pass Max',
    name: 'Max',
    monthlyCost: 100,
    ratePerWS: getCreatorRatePerWS(100),
    summary: 'Same Pro application features with a serious 2160p/120 quality bucket.',
    benefits: [
      'Everything in Pro Pass High',
      '720 monthly stream-hours up to 2160p/120',
      '60h 2160p/120, 120h 2160p/60, 240h 1440p/60, then 300h 480p/60',
      'Same Pro application features',
      'No Group/Stream view cap'
    ]
  },
  {
    id: 'tier-6',
    label: 'Pro Pass Beyond',
    name: 'Beyond',
    monthlyCost: 1000,
    ratePerWS: getCreatorRatePerWS(1000),
    summary: 'Top-end operator tier for sustained 2160p/120 delivery.',
    benefits: [
      'Everything in Pro Pass Max',
      '720 monthly stream-hours up to 2160p/120',
      '720h 2160p/120, subject to fair-use and network conditions',
      'Same Pro application features',
      'No Group/Stream view cap'
    ]
  }
]

export const BIT_BUNDLE_META = [
  { id: 'f', label: 'F', bitCount: 150, amount: 2, bonus: null },
  { id: 'r', label: 'R', bitCount: 382, amount: 5, bonus: '+2% Bonus' },
  { id: 'e1', label: 'E1', bitCount: 788, amount: 10, bonus: '+5% Bonus' },
  { id: 'e2', label: 'E2', bitCount: 1620, amount: 20, bonus: '+8% Bonus' },
  { id: 'd', label: 'D', bitCount: 2914, amount: 35, bonus: '+11% Bonus' },
  { id: 'o', label: 'O', bitCount: 4275, amount: 50, bonus: '+14% Bonus' },
  { id: 'm', label: 'M', bitCount: 8850, amount: 100, bonus: '+18% Bonus' }
]

export const MENU_GROUPS = [
  {
    id: 'product',
    label: 'Product',
    path: '/product',
    activePaths: ['/product'],
    items: [
      { id: 'streaming', badge: 'ST', label: 'Streaming', description: 'Built-in next-gen live broadcasts.', action: { type: 'route', to: '/product#streaming' } },
      { id: 'chat', badge: 'CH', label: 'Chat', description: 'Real-time conversation and community tools.', action: { type: 'route', to: '/product#chat' } },
      { id: 'moderation', badge: 'MD', label: 'Moderation', description: 'Transparent safety systems and creator controls.', action: { type: 'route', to: '/product#moderation' } },
      { id: 'economics', badge: 'EC', label: 'Creator Economics', description: 'Watch-Seconds, Bits, and platform-native payouts.', action: { type: 'route', to: '/product#economics' } }
    ]
  },
  {
    id: 'resources',
    label: 'Resources',
    path: '/resources',
    activePaths: ['/resources', '/about', '/legal', '/contact'],
    items: [
      { id: 'about', badge: 'AB', label: 'About PubSub', description: 'Mission, structure, and technical philosophy.', action: { type: 'route', to: '/resources#about' } },
      { id: 'opensource', badge: 'OS', label: 'Open Source', description: 'Review the public codebase and licensing model.', action: { type: 'external', href: SOURCE_CODE_URL } },
      { id: 'legal', badge: 'LG', label: 'Legal', description: 'Terms, trademark policy, and platform documents.', action: { type: 'route', to: '/resources#legal' } },
      { id: 'contact', badge: 'CT', label: 'Contact', description: 'Reach the team for help, legal, or reporting.', action: { type: 'route', to: '/resources#contact' } }
    ]
  },
  {
    id: 'community',
    label: 'Community',
    path: '/community',
    activePaths: ['/community', '/early-access'],
    items: [
      { id: 'earlyaccess', badge: 'EA', label: 'Early Access', description: 'Apply to join the beta and help shape the platform.', action: { type: 'route', to: '/community#early-access' } },
      { id: 'creators', badge: 'CR', label: 'For Creators', description: 'Who we are onboarding and what we are looking for.', action: { type: 'route', to: '/community#creators' } },
      { id: 'mission', badge: 'MS', label: 'Mission', description: 'Why PubSub exists and what it is replacing.', action: { type: 'route', to: '/community#mission' } },
      { id: 'roadmap', badge: 'RM', label: 'Roadmap', description: 'What is shipping during beta and beyond.', action: { type: 'route', to: '/community#roadmap' } }
    ]
  },
  {
    id: 'support',
    label: 'Support',
    path: '/support',
    activePaths: ['/support', '/login', '/register'],
    items: [
      { id: 'help', badge: 'HP', label: 'Help', description: 'General support and product questions.', action: { type: 'route', to: '/support#help' } },
      { id: 'signin', badge: 'SI', label: 'Sign in', description: 'Access your existing PubSub account.', action: { type: 'url', href: SIGN_IN_URL } },
      { id: 'report', badge: 'RP', label: 'Report Safety Issue', description: 'Flag suspicious or harmful platform behavior.', action: { type: 'route', to: '/support#report' } },
      { id: 'contact-support', badge: 'CS', label: 'Contact', description: 'Talk to the team directly.', action: { type: 'route', to: '/support#contact' } }
    ]
  },
  {
    id: 'pricing',
    label: 'Pricing',
    path: '/pricing',
    activePaths: ['/pricing'],
    items: [
      { id: 'tiers', badge: 'AT', label: 'Access Tiers', description: 'Learn how tiers shape quality, tools, and access.', action: { type: 'route', to: '/pricing#tiers' } },
      { id: 'returns', badge: 'WS', label: 'Creator Returns', description: 'Understand how Watch-Seconds and Bits work.', action: { type: 'route', to: '/pricing#creator-returns' } },
      { id: 'signup', badge: 'IC', label: 'Invite Code Sign Up', description: 'Already have a code? Go straight to account creation.', action: { type: 'route', to: '/pricing#invite-code' } },
      { id: 'getaccess', badge: 'GA', label: 'Get Access', description: 'Request early access to the beta program.', action: { type: 'route', to: '/pricing#get-access' } }
    ]
  }
]
