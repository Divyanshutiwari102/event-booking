import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

/** A single seed event. Price is rupees (max 2 decimals); stored as paise. */
export interface SeedEvent {
  eventCode: string;
  name: string;
  venue: string;            // includes the city
  category: string;         // one of: concert | conference | sports | theatre
  dateTime: Date;           // upcoming, relative to now
  price: number;            // rupees
  seatsAvailable: number;
}

function futureDays(days: number): Date {
  return new Date(Date.now() + days * 86400000);
}

/**
 * The 6 design events (EVT-1042 to EVT-1047). Prices are rupees per the
 * design; seats per the design. Categories are exactly concert / conference /
 * sports / theatre — no comedy. One event (EVT-1047) has 0 seats so it is
 * sold out.
 */
export const SEED_EVENTS: SeedEvent[] = [
  {
    eventCode: 'EVT-1042',
    name: 'Midnight Resonance World Tour',
    venue: 'Madison Square Garden, New York, NY',
    category: 'concert',
    dateTime: futureDays(10),
    price: 129,
    seatsAvailable: 48,
  },
  {
    eventCode: 'EVT-1043',
    name: 'Nexus AI & Cloud Summit 2026',
    venue: 'Moscone West, San Francisco, CA',
    category: 'conference',
    dateTime: futureDays(20),
    price: 299,
    seatsAvailable: 112,
  },
  {
    eventCode: 'EVT-1044',
    name: 'T20 Champions Night Clash',
    venue: 'Melbourne Cricket Ground, Melbourne',
    category: 'sports',
    dateTime: futureDays(30),
    price: 85,
    seatsAvailable: 14,
  },
  {
    eventCode: 'EVT-1045',
    name: 'Champions Derby: North vs South',
    venue: 'Wembley Stadium, London, UK',
    category: 'sports',
    dateTime: futureDays(40),
    price: 145,
    seatsAvailable: 230,
  },
  {
    eventCode: 'EVT-1046',
    name: 'The Glass Symphony — Live on Stage',
    venue: 'Royal Lyceum Theatre, Edinburgh',
    category: 'theatre',
    dateTime: futureDays(50),
    price: 95,
    seatsAvailable: 19,
  },
  {
    eventCode: 'EVT-1047',
    name: 'Neon Horizon Music Festival',
    venue: 'Red Rocks Amphitheatre, Morrison, CO',
    category: 'concert',
    dateTime: futureDays(60),
    price: 165,
    seatsAvailable: 0,
  },
];

/**
 * Idempotently creates the seed events for an already-existing admin.
 * Separate from the CLI runner so it can be unit-tested without a database.
 * Running it twice does not duplicate events (eventCode is unique and
 * createMany uses skipDuplicates).
 */
export async function seedEvents(prisma: PrismaClient, adminId: string) {
  return prisma.event.createMany({
    data: SEED_EVENTS.map((e) => ({
      eventCode: e.eventCode,
      name: e.name,
      venue: e.venue,
      category: e.category,
      dateTime: e.dateTime,
      pricePaise: Math.round(e.price * 100),
      seatsAvailable: e.seatsAvailable,
      createdById: adminId,
    })),
    skipDuplicates: true,
  });
}

/**
 * Full DEV-database seed: upsert the admin from env, clear old bookings,
 * events and non-admin users, then seed the 6 events. Safe to re-run.
 * Never touches event_booking_test.
 */
export async function seed(prisma: PrismaClient) {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set (seed creds come from env, never hardcoded)');
  }

  const salt = Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);
  const passwordHash = await bcrypt.hash(adminPassword, salt);

  // Admin created by seed script; register never accepts a role.
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: 'ADMIN', password: passwordHash },
    create: { email: adminEmail, password: passwordHash, role: 'ADMIN' },
  });

  // DEV database hygiene: clear old bookings, events and non-admin users first.
  await prisma.booking.deleteMany({});
  await prisma.event.deleteMany({});
  await prisma.user.deleteMany({ where: { role: { not: 'ADMIN' } } });

  await seedEvents(prisma, admin.id);

  return { admin, eventCount: SEED_EVENTS.length };
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const { admin, eventCount } = await seed(prisma);
    console.log(`Seeded ${eventCount} events for admin ${admin.email}`);
  } finally {
    await prisma.$disconnect();
  }
}

// Only run when executed as a script (ts-node prisma/seed.ts), not when
// imported by tests.
if (require.main === module) {
  main()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
