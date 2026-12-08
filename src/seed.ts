import { prisma } from './lib/prisma';
import { Role } from '@prisma/client';
import { hash } from 'bcrypt';
import * as config from '../config/settings.development.json';
import { buildCatalog } from './lib/catalog';
import { CATALOG_TERM } from './data/courseCatalog';
import { seedCatalog } from './lib/db/seed-catalog';

/** Catalog seeding lives in src/lib/db/seed-catalog.ts (shared with tests). */
async function seedCourses() {
  await seedCatalog(prisma, buildCatalog());
}

async function main() {
  console.log(`Seeding the database (term ${CATALOG_TERM})`);
  const password = await hash('changeme', 10);
  for (const account of config.defaultAccounts) {
    const role = account.role as Role || Role.USER;
    console.log(`  Creating user: ${account.email} with role: ${role}`);
    await prisma.user.upsert({
      where: { email: account.email },
      update: {},
      create: {
        email: account.email,
        password,
        role,
      },
    });
  }
  await seedCourses();
}
main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
