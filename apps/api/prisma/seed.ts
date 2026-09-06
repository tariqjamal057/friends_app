import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const CATEGORIES = [
  { name: 'Friendship', slug: 'friendship', icon: '🤝', accentColor: '#7c3aed', sortOrder: 1 },
  { name: 'Conversation', slug: 'conversation', icon: '💬', accentColor: '#ec4899', sortOrder: 2 },
  { name: 'Gaming', slug: 'gaming', icon: '🎮', accentColor: '#22c55e', sortOrder: 3 },
  { name: 'Music', slug: 'music', icon: '🎵', accentColor: '#f59e0b', sortOrder: 4 },
  { name: 'Learning', slug: 'learning', icon: '📚', accentColor: '#3b82f6', sortOrder: 5 },
];

const SUBCATEGORIES: Record<string, Array<{ name: string; slug: string }>> = {
  friendship: [
    { name: 'Casual hangout', slug: 'casual-hangout' },
    { name: 'Meet new people', slug: 'meet-new-people' },
    { name: 'Community events', slug: 'community-events' },
  ],
  conversation: [
    { name: 'Deep talks', slug: 'deep-talks' },
    { name: 'Q&A / AMA', slug: 'q-and-a' },
    { name: 'Debate', slug: 'debate' },
    { name: 'Storytelling', slug: 'storytelling' },
  ],
  gaming: [
    { name: 'Shooter', slug: 'shooter' },
    { name: 'MOBA', slug: 'moba' },
    { name: 'Battle royale', slug: 'battle-royale' },
    { name: 'Cozy games', slug: 'cozy-games' },
    { name: 'Chess & board', slug: 'chess-board' },
  ],
  music: [
    { name: 'Live singing', slug: 'live-singing' },
    { name: 'Karaoke', slug: 'karaoke' },
    { name: 'DJ sets', slug: 'dj-sets' },
    { name: 'Instrumentals', slug: 'instrumentals' },
  ],
  learning: [
    { name: 'Languages', slug: 'languages' },
    { name: 'Coding', slug: 'coding' },
    { name: 'Career advice', slug: 'career-advice' },
    { name: 'Study together', slug: 'study-together' },
  ],
};

const TOKEN_PACKAGES = [
  { name: 'Starter', tokens: 100, bonusTokens: 10, priceInr: 99, sortOrder: 1 },
  { name: 'Popular', tokens: 500, bonusTokens: 75, priceInr: 449, popular: true, sortOrder: 2 },
  { name: 'Super Fan', tokens: 1000, bonusTokens: 200, priceInr: 849, sortOrder: 3 },
  { name: 'Mega Fan', tokens: 5000, bonusTokens: 1500, priceInr: 3999, sortOrder: 4 },
];

const GIFT_CATALOG = [
  { name: 'Rose', iconUrl: '🌹', tokenPrice: 10, sortOrder: 1 },
  { name: 'Heart', iconUrl: '❤️', tokenPrice: 25, sortOrder: 2 },
  { name: 'Star', iconUrl: '⭐', tokenPrice: 50, sortOrder: 3 },
  { name: 'Fire', iconUrl: '🔥', tokenPrice: 100, sortOrder: 4 },
  { name: 'Crown', iconUrl: '👑', tokenPrice: 500, sortOrder: 5 },
  { name: 'Diamond', iconUrl: '💎', tokenPrice: 1000, sortOrder: 6 },
];

const HELP_CATEGORIES = [
  {
    name: 'Getting Started',
    slug: 'getting-started',
    sortOrder: 1,
    articles: [
      {
        title: 'Creating your account',
        slug: 'creating-your-account',
        body: 'Sign up with your email or phone number, then verify with the OTP code we send you. Once verified you can follow creators, join live rooms, and buy tokens.',
      },
      {
        title: 'Watching a live stream',
        slug: 'watching-a-live-stream',
        body: 'Open the Live directory or Home feed and tap any creator who is live. Viewers must be signed in to watch. Chat becomes available once you join the room.',
      },
    ],
  },
  {
    name: 'Tokens & Payments',
    slug: 'tokens-payments',
    sortOrder: 2,
    articles: [
      {
        title: 'Buying tokens',
        slug: 'buying-tokens',
        body: 'Tokens are purchased in INR packs via Razorpay. Open Wallet → Buy Tokens, pick a pack, and confirm. Tokens are credited instantly after payment succeeds.',
      },
      {
        title: 'Refunds and failed payments',
        slug: 'refunds-and-failed-payments',
        body: 'If money was debited but tokens were not credited, wait 10 minutes — most pending payments settle automatically. If not, raise a support ticket with your payment reference.',
      },
    ],
  },
  {
    name: 'Safety',
    slug: 'safety',
    sortOrder: 3,
    articles: [
      {
        title: 'Blocking another user',
        slug: 'blocking-another-user',
        body: 'Open a profile or tap a chat message, choose Block. Blocked users cannot message you, see your activity, or join rooms you are in as a moderator.',
      },
      {
        title: 'Reporting content or users',
        slug: 'reporting-content-or-users',
        body: 'Use Report on any profile, message, or live room. Our moderation team reviews every report and will act on violations of the community guidelines.',
      },
    ],
  },
  {
    name: 'Account',
    slug: 'account',
    sortOrder: 4,
    articles: [
      {
        title: 'Enabling two-factor authentication',
        slug: 'enabling-two-factor-authentication',
        body: 'Go to Account Security → Two-factor authentication → Enable. We send a one-time code to your email each time you log in from a new device.',
      },
      {
        title: 'Managing devices and sessions',
        slug: 'managing-devices-and-sessions',
        body: 'Account Security shows every device with an active session. You can revoke individual devices or log out everywhere else with one tap.',
      },
    ],
  },
];

const FEATURE_FLAGS = [
  { key: 'trending_page', enabled: true, description: 'Trending discovery page (DISC-04)' },
  { key: 'private_sessions', enabled: true, description: '1:1 voice/video sessions' },
  { key: 'memberships', enabled: true, description: 'Creator membership plans' },
  { key: 'scheduled_streams', enabled: true, description: 'Studio schedule + auto-start' },
];

async function main() {
  for (const cat of CATEGORIES) {
    const category = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
    const subs = SUBCATEGORIES[cat.slug] ?? [];
    for (let i = 0; i < subs.length; i += 1) {
      const sub = subs[i]!;
      await prisma.subcategory.upsert({
        where: { slug: sub.slug },
        update: { name: sub.name, categoryId: category.id, sortOrder: i + 1 },
        create: { name: sub.name, slug: sub.slug, categoryId: category.id, sortOrder: i + 1 },
      });
    }
  }

  for (const pkg of TOKEN_PACKAGES) {
    await prisma.tokenPackage.upsert({
      where: { id: pkg.name.toLowerCase().replace(/\s+/g, '-') },
      update: pkg,
      create: { ...pkg, id: pkg.name.toLowerCase().replace(/\s+/g, '-') },
    });
  }

  for (const gift of GIFT_CATALOG) {
    await prisma.giftCatalog.upsert({
      where: { id: gift.name.toLowerCase() },
      update: gift,
      create: { ...gift, id: gift.name.toLowerCase() },
    });
  }

  const admin = await prisma.user.upsert({
    where: { email: 'admin@friendlive.dev' },
    update: {},
    create: {
      email: 'admin@friendlive.dev',
      passwordHash: await bcrypt.hash('admin12345', 10),
      role: 'admin',
      emailVerified: true,
    },
  });

  const demoCreators = [
    {
      email: 'creator1@friendlive.dev',
      displayName: 'Luna Streams',
      handle: 'luna',
      bio: 'Music & late-night chats.',
      categories: ['music', 'conversation'],
      subcategories: ['live-singing', 'karaoke', 'deep-talks'],
      country: 'India',
      ageGroup: '25-34',
      ethnicity: 'South Asian',
      bodyType: 'Slim',
      hairColor: 'Black',
      privateShows: true,
      popular: true,
    },
    {
      email: 'creator2@friendlive.dev',
      displayName: 'PixelPriest',
      handle: 'pixelpriest',
      bio: 'Gaming every evening.',
      categories: ['gaming'],
      subcategories: ['shooter', 'battle-royale'],
      country: 'United States',
      ageGroup: '18-24',
      ethnicity: 'White',
      bodyType: 'Athletic',
      hairColor: 'Brown',
      privateShows: false,
      popular: false,
    },
    {
      email: 'creator3@friendlive.dev',
      displayName: 'Nova Talks',
      handle: 'nova',
      bio: 'Deep conversations.',
      categories: ['conversation'],
      subcategories: ['deep-talks', 'q-and-a'],
      country: 'Brazil',
      ageGroup: '35-44',
      ethnicity: 'Latina',
      bodyType: 'Curvy',
      hairColor: 'Black',
      privateShows: true,
      popular: true,
    },
  ];

  for (const c of demoCreators) {
    const user = await prisma.user.upsert({
      where: { email: c.email },
      update: {},
      create: {
        email: c.email,
        passwordHash: await bcrypt.hash('creator12345', 10),
        role: 'creator',
        emailVerified: true,
      },
    });
    await prisma.creatorProfile.upsert({
      where: { handle: c.handle },
      update: {
        displayName: c.displayName,
        bio: c.bio,
        categories: c.categories,
        subcategories: c.subcategories,
        country: c.country,
        ageGroup: c.ageGroup,
        ethnicity: c.ethnicity,
        bodyType: c.bodyType,
        hairColor: c.hairColor,
        privateShows: c.privateShows,
        popular: c.popular,
      },
      create: {
        userId: user.id,
        displayName: c.displayName,
        handle: c.handle,
        bio: c.bio,
        categories: c.categories,
        subcategories: c.subcategories,
        country: c.country,
        ageGroup: c.ageGroup,
        ethnicity: c.ethnicity,
        bodyType: c.bodyType,
        hairColor: c.hairColor,
        privateShows: c.privateShows,
        popular: c.popular,
        verificationStatus: 'verified',
      },
    });
    await prisma.creatorRates.upsert({
      where: { creatorId: user.id },
      update: {
        voiceRatePerMinTokens: 30,
        videoRatePerMinTokens: 60,
        groupRoomPriceTokens: 100,
        giftsEnabled: true,
      },
      create: {
        creatorId: user.id,
        voiceRatePerMinTokens: 30,
        videoRatePerMinTokens: 60,
        groupRoomPriceTokens: 100,
        giftsEnabled: true,
      },
    });
  }

  // --- Phase 3: help center, feature flags, demo trust & ops data ---

  for (const hc of HELP_CATEGORIES) {
    const category = await prisma.helpCategory.upsert({
      where: { slug: hc.slug },
      update: { name: hc.name, sortOrder: hc.sortOrder },
      create: { name: hc.name, slug: hc.slug, sortOrder: hc.sortOrder },
    });
    for (const a of hc.articles) {
      await prisma.helpArticle.upsert({
        where: { slug: a.slug },
        update: { title: a.title, body: a.body, categoryId: category.id },
        create: { ...a, categoryId: category.id },
      });
    }
  }

  for (const flag of FEATURE_FLAGS) {
    await prisma.featureFlag.upsert({
      where: { key: flag.key },
      update: {},
      create: flag,
    });
  }

  // Demo viewers used by reports / tickets / blocks.
  const viewerSeeds = [
    { email: 'viewer1@friendlive.dev', displayName: 'Aarav' },
    { email: 'viewer2@friendlive.dev', displayName: 'Diya' },
    { email: 'viewer3@friendlive.dev', displayName: 'Kabir' },
  ];
  const viewers: Record<string, string> = {};
  for (const v of viewerSeeds) {
    const user = await prisma.user.upsert({
      where: { email: v.email },
      update: {},
      create: {
        email: v.email,
        passwordHash: await bcrypt.hash('viewer12345', 10),
        role: 'viewer',
        emailVerified: true,
        displayName: v.displayName,
      },
    });
    viewers[v.email] = user.id;
  }

  const creator1 = await prisma.user.findUnique({ where: { email: 'creator1@friendlive.dev' } });
  const creator2 = await prisma.user.findUnique({ where: { email: 'creator2@friendlive.dev' } });

  if (creator1 && creator2 && (await prisma.report.count()) === 0) {
    // Open report on a stream + open report on a user + already-actioned report.
    await prisma.report.createMany({
      data: [
        {
          reporterId: viewers['viewer1@friendlive.dev']!,
          targetType: 'stream',
          targetId: 'demo-room-1',
          reason: 'inappropriate_content',
          description: 'Background visuals are not appropriate for the category.',
        },
        {
          reporterId: viewers['viewer2@friendlive.dev']!,
          targetType: 'user',
          targetId: viewers['viewer3@friendlive.dev']!,
          reason: 'harassment',
          description: 'Kept sending abusive direct messages after being asked to stop.',
        },
      ],
    });

    const actioned = await prisma.report.create({
      data: {
        reporterId: viewers['viewer3@friendlive.dev']!,
        targetType: 'message',
        targetId: 'demo-message-1',
        reason: 'spam',
        description: 'Repeated scam links in chat.',
      },
    });
    await prisma.moderationAction.create({
      data: {
        moderatorId: admin.id,
        targetUserId: viewers['viewer2@friendlive.dev']!,
        reportId: actioned.id,
        action: 'warn',
        reason: 'Spam links in chat — first offence.',
      },
    });
    await prisma.report.update({
      where: { id: actioned.id },
      data: { status: 'actioned', moderatorId: admin.id, resolution: 'Warned user.' },
    });

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: viewers['viewer1@friendlive.dev']!,
        category: 'payments',
        subject: 'Tokens not credited after purchase',
        status: 'in_progress',
        priority: 'high',
        messages: {
          create: [
            {
              senderId: viewers['viewer1@friendlive.dev']!,
              senderType: 'user',
              message: 'I paid ₹449 for the Popular pack but my balance is unchanged. Order receipt attached.',
            },
            {
              senderId: admin.id,
              senderType: 'support',
              message: 'Thanks for the receipt — we located the payment and it is settling. Tokens should appear within 10 minutes; we are monitoring it.',
            },
          ],
        },
      },
    });

    if (creator1) {
      await prisma.payout.create({
        data: {
          creatorId: creator1.id,
          amountInr: 12500,
          period: '2026-07',
          status: 'pending',
        },
      });
      await prisma.scheduledStream.createMany({
        data: [
          {
            creatorId: creator1.id,
            title: 'Friday night acoustic set',
            description: 'Requests open — bring your favourite songs.',
            scheduledAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
          },
          {
            creatorId: creator2!.id,
            title: 'Ranked grind until we win',
            scheduledAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          },
        ],
      });
      await prisma.creatorProfile.update({
        where: { userId: creator1.id },
        data: { wordFilters: ['scam', 'crypto', 'follow4follow'] },
      });
    }

    await prisma.block.createMany({
      data: [
        { blockerId: viewers['viewer2@friendlive.dev']!, blockedId: viewers['viewer3@friendlive.dev']!, reason: 'harassment' },
      ],
      skipDuplicates: true,
    });

    console.log(`Seeded Phase 3 demo data (reports, ticket ${ticket.id}, payout, schedule).`);
  }

  // eslint-disable-next-line no-console
  console.log(
    `Seeded ${CATEGORIES.length} categories, ${TOKEN_PACKAGES.length} token packages, ${GIFT_CATALOG.length} gifts, admin ${admin.email}, and 3 demo creators.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
