import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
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

  const now = new Date();
  const future = (days: number) => new Date(Date.now() + days * 86400000);

  await prisma.event.createMany({
    data: [
      {
        eventCode: 'CONCERT-2026-001',
        name: 'Symphony Night',
        venue: 'Grand Hall',
        category: 'concert',
        dateTime: future(30),
        pricePaise: 120000, // ₹1,200.00
        seatsAvailable: 100,
        createdById: admin.id,
      },
      {
        eventCode: 'CONF-2026-002',
        name: 'Tech Summit 2026',
        venue: 'Convention Center',
        category: 'conference',
        dateTime: future(45),
        pricePaise: 250000, // ₹2,500.00
        seatsAvailable: 200,
        createdById: admin.id,
      },
      {
        eventCode: 'SPORTS-2026-003',
        name: 'City Marathon',
        venue: 'Central Park',
        category: 'sports',
        dateTime: future(60),
        pricePaise: 80000, // ₹800.00
        seatsAvailable: 500,
        createdById: admin.id,
      },
      {
        eventCode: 'THEATRE-2026-004',
        name: 'Romeo and Juliet',
        venue: 'City Playhouse',
        category: 'theatre',
        dateTime: future(20),
        pricePaise: 60000, // ₹600.00
        seatsAvailable: 8, // few seats
        createdById: admin.id,
      },
      {
        eventCode: 'COMEDY-2026-005',
        name: 'Stand-up Night',
        venue: 'Laugh Factory',
        category: 'comedy',
        dateTime: future(15),
        pricePaise: 40000, // ₹400.00
        seatsAvailable: 120,
        createdById: admin.id,
      },
    ],
    skipDuplicates: true,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });