require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Article = require('../models/Article');
const { generateSlug, estimateReadTime } = require('../utils/slug');

const SAMPLE_IMAGES = {
  architecture:
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=80',
  writing:
    'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=1400&q=80',
  code:
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1400&q=80',
  design:
    'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=1400&q=80',
  coffee:
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1400&q=80',
  workspace:
    'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1400&q=80',
  city:
    'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=1400&q=80',
};

async function upsertUser({ name, email, password, role, bio }) {
  const normalized = email.toLowerCase();
  let user = await User.findOne({ email: normalized });
  if (!user) {
    const passwordHash = await User.hashPassword(password);
    user = await User.create({ name, email: normalized, passwordHash, role, bio });
    console.log(`Created ${role}: ${normalized}`);
  } else {
    console.log(`Exists ${role}: ${normalized}`);
  }
  return user;
}

async function seed() {
  await connectDB();

  const admin = await upsertUser({
    name: process.env.ADMIN_NAME || 'Platform Admin',
    email: process.env.ADMIN_EMAIL || 'admin@inkspire.local',
    password: process.env.ADMIN_PASSWORD || 'Admin@12345',
    role: 'admin',
    bio: 'Chief editor and platform administrator at GullyGreek Articles.',
  });

  const superuser = await upsertUser({
    name: 'Aarav Mehta',
    email: 'superuser@inkspire.local',
    password: 'Password@123',
    role: 'superuser',
    bio: 'Staff engineer, systems architect, and long-form technical storyteller.',
  });

  const readerAuthor = await upsertUser({
    name: 'Maya Lin',
    email: 'maya@inkspire.local',
    password: 'Password@123',
    role: 'user',
    bio: 'Product designer exploring calm software, typography, and human attention.',
  });

  const sampleArticles = [
    {
      title: 'Why Calm Editorial Interfaces Keep Readers Coming Back',
      subtitle: 'Notes on typography, generous whitespace, and letting great writing breathe online.',
      tags: ['design', 'typography', 'writing'],
      isPaid: false,
      headerImage: SAMPLE_IMAGES.writing,
      middleImage: SAMPLE_IMAGES.coffee,
      conclusionImage: SAMPLE_IMAGES.design,
      extraImages: [SAMPLE_IMAGES.workspace],
      author: readerAuthor._id,
      clapsCount: 42,
      views: 318,
      body: `Great reading platforms understand a quiet truth: the interface should step back the moment a reader clicks a headline. When margins expand, line lengths settle around sixty-five characters, and serif letterforms carry the prose, cognitive friction disappears.

Writers notice this difference immediately too. Publishing feels less like filling out a database form and more like pinning a crisp galley proof onto a sunlit desk.

The middle of a long essay is where pacing matters most. A single well-placed photograph resets visual rhythm and anchors the reader's imagination before the next argument arrives.

Typography is not mere decoration. Line height, subtle ink contrast against warm paper-white backgrounds, and disciplined hierarchy quietly tell the reader what deserves slow attention and what is simply supporting context.

When platforms resist pop-up clutter and autoplay distractions, trust compounds. Readers finish articles instead of skimming the first paragraph and closing the tab.

In the end, enduring digital publishing borrows its finest instincts from print journalism—clarity, proportion, and respect for the reader's time.`,
    },
    {
      title: 'Designing Server-Enforced Paywalls Without Breaking Reading Flow',
      subtitle: 'Why hiding content in CSS fails, and how to deliver an exact 20% preview straight from Express.',
      tags: ['engineering', 'security', 'nodejs'],
      isPaid: true,
      headerImage: SAMPLE_IMAGES.code,
      middleImage: SAMPLE_IMAGES.architecture,
      conclusionImage: SAMPLE_IMAGES.workspace,
      extraImages: [SAMPLE_IMAGES.city, SAMPLE_IMAGES.design],
      author: superuser._id,
      clapsCount: 97,
      views: 642,
      body: `Every subscription platform eventually learns the same hard lesson: a paywall implemented only in the browser is not a paywall at all. Blurring text with CSS or slicing an array inside a React component still sends one hundred percent of the paid essay over the network, where anyone can read it in seconds through DevTools.

The durable solution moves the decision into the API boundary. When an unauthenticated visitor requests a premium article, the server checks for a valid JWT, detects that no session is present, and returns only the opening twenty percent of the words.

Paragraph boundaries should remain intact during truncation so the opening reads gracefully like a magazine excerpt. An ellipsis signals the pause right where curiosity peaks, followed naturally by a gentle gradient fade and a clear Login call to action.

Equally important is protecting secondary media assets. Middle photos, conclusion illustrations, and supplementary gallery images stay withheld on locked responses so the entire premium reading experience unlocks together once the reader signs in.

After authentication succeeds, the client automatically redirects back to the original article URL using a query parameter. The browser fetches the same endpoint again—this time with a verified token—and immediately renders the full essay without forcing the reader to hunt for it twice.

Pairing this gate with flexible pricing empowers independent authors. With no arbitrary price band imposed by the platform, a creator can share a crisp pocket guide for free, mark a deep technical teardown at any custom price, and retain total ownership over how their work is valued.

Finally, real-time WebSocket rooms let logged-in readers see live engagement—claps, reader counts, and thoughtful replies—turning solitary reading into a living editorial salon.`,
    },
    {
      title: 'Building Scalable Creator Systems with Next.js, Express, and MongoDB',
      subtitle: 'A practical blueprint for separating client rendering from real-time backend APIs.',
      tags: ['nextjs', 'mongodb', 'architecture'],
      isPaid: true,
      headerImage: SAMPLE_IMAGES.architecture,
      middleImage: SAMPLE_IMAGES.code,
      conclusionImage: SAMPLE_IMAGES.city,
      extraImages: [],
      author: superuser._id,
      clapsCount: 64,
      views: 495,
      body: `Splitting a modern publishing platform into separate client and server directories creates clarity from day one. Each side owns its own dependencies, environment variables, security boundary, and deployment lifecycle.

The Next.js client focuses on speed, typography, and interactive polish. Google Fonts define the editorial voice, FontAwesome icons provide crisp visual cues, and a lazy-loaded Three.js hero brings quiet spatial depth to the homepage without weighing down article pages.

Meanwhile, the Express server acts as the authoritative source of truth. Mongoose schemas formalize relationships between users, articles, comments, and notifications. Role-based middleware separates casual readers, publishing authors, superusers, and the platform administrator.

Socket.io layers live presence on top of standard REST endpoints. When a reader opens a story, their socket joins an article-specific room so active reader counts, claps, and new comments update instantaneously across every open tab.

For administrators, consolidated management routes allow adding or removing any user or article with cascading cleanup so orphaned comments and broken bookmarks never linger in MongoDB.

Clean architecture is rarely about clever abstractions. It is about clear boundaries that make every future feature—from cloud media storage to payment gateways—easy to plug in without rewriting the foundation.`,
    },
    {
      title: 'Five Photography Habits That Instantly Elevate Long-Form Essays',
      subtitle: 'How to pair your compulsory header image with optional middle, conclusion, and extra photos.',
      tags: ['photography', 'storytelling', 'creativity'],
      isPaid: false,
      headerImage: SAMPLE_IMAGES.city,
      middleImage: SAMPLE_IMAGES.workspace,
      conclusionImage: SAMPLE_IMAGES.coffee,
      extraImages: [SAMPLE_IMAGES.writing],
      author: admin._id,
      clapsCount: 31,
      views: 215,
      body: `Every compelling article begins with a single visual promise. Your compulsory header image earns the reader's click and sets the emotional temperature before the very first sentence lands.

Once the story gains momentum, an optional middle photo can serve as a deliberate breathing point. Choose an image that advances the narrative—a diagram, a behind-the-scenes moment, or a striking detail that echoes the core thesis.

Near the closing paragraphs, a conclusion image gives your final takeaway lasting memory. Readers often scroll back up just to linger on a well-chosen parting frame.

And when a tutorial, travelogue, or photo essay calls for richer evidence, the extra gallery lets you include additional photographs without overwhelming the prose column.`,
    },
  ];

  for (const data of sampleArticles) {
    const exists = await Article.findOne({ title: data.title });
    if (!exists) {
      await Article.create({
        ...data,
        slug: generateSlug(data.title),
        readTimeMinutes: estimateReadTime(data.body),
        status: 'published',
      });
      console.log(`Seeded article: "${data.title}" (${data.isPaid ? 'PAID' : 'FREE'})`);
    } else {
      console.log(`Exists article: "${data.title}"`);
    }
  }

  console.log('\nSeed complete!');
  console.log('--- Demo Credentials ---');
  console.log(`Admin     : ${admin.email} / ${process.env.ADMIN_PASSWORD || 'Admin@12345'}`);
  console.log('Superuser : superuser@inkspire.local / Password@123');
  console.log('User      : maya@inkspire.local / Password@123');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
