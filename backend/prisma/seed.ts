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
 * The 12 Indian sample events (EVT-1042 to EVT-1053). Prices are rupees per
 * the design; seats per the design. Categories are exactly concert / conference /
 * sports / theatre. One event (EVT-1047) has 0 seats so it is sold out;
 * exactly two more events (EVT-1044, EVT-1051) have fewer than 20 seats.
 * EVT-1049 is the designated sample event: Incubyte Craft Conf 2026 (sample).
 */
export const SEED_EVENTS: SeedEvent[] = [
  {
    eventCode: 'EVT-1042',
    name: 'Sufi Raga Night',
    venue: 'Jawaharlal Nehru Stadium, New Delhi',
    category: 'concert',
    dateTime: futureDays(10),
    price: 799,
    seatsAvailable: 200,
  },
  {
    eventCode: 'EVT-1043',
    name: 'Startup Bharat Summit 2026',
    venue: 'Hyderabad International Convention Centre, Hyderabad',
    category: 'conference',
    dateTime: futureDays(18),
    price: 1499,
    seatsAvailable: 120,
  },
  {
    eventCode: 'EVT-1044',
    name: 'Kabaddi City Clash',
    venue: 'Gachibowli Indoor Stadium, Hyderabad',
    category: 'sports',
    dateTime: futureDays(25),
    price: 599,
    seatsAvailable: 15,
  },
  {
    eventCode: 'EVT-1045',
    name: 'Bengaluru Rangotsava',
    venue: 'Ranga Shankara, Bengaluru',
    category: 'theatre',
    dateTime: futureDays(35),
    price: 499,
    seatsAvailable: 130,
  },
  {
    eventCode: 'EVT-1046',
    name: 'Mumbai Indie Fusion Nights',
    venue: 'Mahalaxmi Lawns, Mumbai',
    category: 'concert',
    dateTime: futureDays(45),
    price: 1299,
    seatsAvailable: 300,
  },
  {
    eventCode: 'EVT-1047',
    name: 'City Sprint 10K',
    venue: 'Nehru Park, New Delhi',
    category: 'sports',
    dateTime: futureDays(55),
    price: 299,
    seatsAvailable: 0,
  },
  {
    eventCode: 'EVT-1048',
    name: 'Pune Theatre Festival',
    venue: 'Tilak Smarak Mandir, Pune',
    category: 'theatre',
    dateTime: futureDays(65),
    price: 379,
    seatsAvailable: 95,
  },
  {
    eventCode: 'EVT-1049',
    name: 'Incubyte Craft Conf 2026 (sample)',
    venue: 'Convention Centre, Ahmedabad',
    category: 'conference',
    dateTime: futureDays(72),
    price: 999,
    seatsAvailable: 150,
  },
  {
    eventCode: 'EVT-1050',
    name: 'Goa Jazz by the Sea',
    venue: 'Agonda Beach Arena, Goa',
    category: 'concert',
    dateTime: futureDays(80),
    price: 999,
    seatsAvailable: 88,
  },
  {
    eventCode: 'EVT-1051',
    name: 'Ahmedabad Badminton Open',
    venue: 'FLAME Sports Arena, Ahmedabad',
    category: 'sports',
    dateTime: futureDays(85),
    price: 449,
    seatsAvailable: 12,
  },
  {
    eventCode: 'EVT-1052',
    name: 'Kolkata Monsoon Play',
    venue: 'Nandikar, Kolkata',
    category: 'theatre',
    dateTime: futureDays(88),
    price: 329,
    seatsAvailable: 75,
  },
  {
    eventCode: 'EVT-1053',
    name: 'Chennai Carnatic Evening',
    venue: 'Music Academy, Chennai',
    category: 'concert',
    dateTime: futureDays(90),
    price: 699,
    seatsAvailable: 220,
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
 * events and non-admin users, then seed the 12 events. Safe to re-run.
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
