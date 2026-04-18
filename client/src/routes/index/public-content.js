export const SIGN_IN_URL = '/account-portal/sign-in'
export const SIGN_UP_URL = '/account-portal/sign-up'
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

export const TIER_META = [
  {
    id: 'tier-1',
    label: 'Tier 1',
    name: 'Emerald',
    monthlyCost: 2,
    ratePerWS: 0,
    summary: 'Entry access with the core experience.',
    benefits: [
      'Emerald badge',
      'Access to Tier 1-restricted cards',
      'Can join chats and listen to podcasts',
      'Create chat cards',
      'Profile customization: avatar and color',
      'Card user-limit capped at 50 joinable users'
    ]
  },
  {
    id: 'tier-2',
    label: 'Tier 2',
    name: 'Sapphire',
    monthlyCost: 10,
    ratePerWS: 0.0000148,
    summary: 'Adds watch-second allocation and stronger creator support.',
    benefits: [
      'All previous tier perks',
      'Sapphire badge',
      'Access to Tier 2-restricted cards and below',
      'Can view streams',
      'Create chat, podcast, and stream cards',
      'Profile customization: banner, secondary color, and name color',
      'Card user-limit capped at 100 joinable users',
      '150 Watch-hours @ 720p/120fps'
    ]
  },
  {
    id: 'tier-3',
    label: 'Tier 3',
    name: 'Ruby',
    monthlyCost: 20,
    ratePerWS: 0.0000296,
    summary: 'Increases creator returns and unlocks more quality headroom.',
    benefits: [
      'All previous tier perks',
      'Ruby badge',
      'Access to Tier 3-restricted cards and below',
      'Content monetization',
      'Card user-limit capped at 1,000 joinable users',
      '150 Watch-hours @ 1080p/120fps',
      'Unlocks emotes and stickers for your community',
      'Creator dashboard'
    ]
  },
  {
    id: 'tier-4',
    label: 'Tier 4',
    name: 'Citrine',
    monthlyCost: 35,
    ratePerWS: 0.0000519,
    summary: 'Higher fidelity, stronger moderation tooling, and more earnings weight.',
    benefits: [
      'All previous tier perks',
      'Citrine badge',
      'Access to Tier 4-restricted cards and below',
      'Card user-limit capped at 10,000 joinable users',
      '175 Watch-hours @ 4K/60fps',
      'Upload custom emotes and stickers beyond defaults',
      'Advanced mod tools: ban logs, word filters, and auto-mod levels'
    ]
  },
  {
    id: 'tier-5',
    label: 'Tier 5',
    name: 'Amethyst',
    monthlyCost: 50,
    ratePerWS: 0.0000741,
    summary: 'Premium viewing and creator economics for power users.',
    benefits: [
      'All previous tier perks',
      'Amethyst badge',
      'Access to Tier 5-restricted cards and below',
      'Card user-limit capped at 100,000 joinable users',
      '200 Watch-hours @ 4K/120fps',
      'Community badges'
    ]
  },
  {
    id: 'tier-6',
    label: 'Tier 6',
    name: 'Onyx',
    monthlyCost: 100,
    ratePerWS: 0.000148,
    summary: 'Maximum allocation tier built for the strongest platform support.',
    benefits: [
      'All previous tier perks',
      'Onyx badge',
      'Access to Tier 6-restricted cards and below',
      'Uncapped @ 4K/120fps',
      'Card user-limit capped at 1,000,000 joinable users',
      'Trophy showcase for profiles',
      'Priority communications with the PubSub team for real-time operations assistance'
    ]
  }
]

export const ORB_BUNDLE_META = [
  { id: 'f', label: 'F', orbCount: 150, amount: 2, bonus: null },
  { id: 'r', label: 'R', orbCount: 382, amount: 5, bonus: '+2% Bonus' },
  { id: 'e1', label: 'E1', orbCount: 788, amount: 10, bonus: '+5% Bonus' },
  { id: 'e2', label: 'E2', orbCount: 1620, amount: 20, bonus: '+8% Bonus' },
  { id: 'd', label: 'D', orbCount: 2914, amount: 35, bonus: '+11% Bonus' },
  { id: 'o', label: 'O', orbCount: 4275, amount: 50, bonus: '+14% Bonus' },
  { id: 'm', label: 'M', orbCount: 8850, amount: 100, bonus: '+18% Bonus' }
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
      { id: 'economics', badge: 'EC', label: 'Creator Economics', description: 'Watch-Seconds, Orbs, and platform-native payouts.', action: { type: 'route', to: '/product#economics' } }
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
    activePaths: ['/support', '/account-portal'],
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
      { id: 'returns', badge: 'WS', label: 'Creator Returns', description: 'Understand how Watch-Seconds and Orbs work.', action: { type: 'route', to: '/pricing#creator-returns' } },
      { id: 'signup', badge: 'IC', label: 'Invite Code Sign Up', description: 'Already have a code? Go straight to account creation.', action: { type: 'route', to: '/pricing#invite-code' } },
      { id: 'getaccess', badge: 'GA', label: 'Get Access', description: 'Request early access to the beta program.', action: { type: 'route', to: '/pricing#get-access' } }
    ]
  }
]
