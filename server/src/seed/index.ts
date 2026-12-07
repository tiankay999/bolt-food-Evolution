/** `npm run seed`: resets the database to the demo data. */
import { connectDb, disconnectDb } from '../config/db';
import { assertEnv, env } from '../config/env';
import { DEMO_PASSWORD } from './data';
import { seedDatabase } from './seed';

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to seed: NODE_ENV is production.');
    process.exit(1);
  }
  assertEnv('mongoUri');

  await connectDb(env.mongoUri);
  console.log('Connected. Wiping and seeding…');

  const summary = await seedDatabase();
  console.log('Seeded:', summary);
  console.log(`Demo accounts (password: ${DEMO_PASSWORD}):`);
  console.log('  customer@demo.com   (peanut allergy, student)');
  console.log('  courier@demo.com');
  console.log('  restaurant@demo.com (Golden Wok)');
  console.log('  agent@demo.com');

  await disconnectDb();
}

main().catch(async (err) => {
  console.error('Seed failed:', err);
  await disconnectDb().catch(() => {});
  process.exit(1);
});
