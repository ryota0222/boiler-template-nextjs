import { afterEach, beforeAll } from 'vitest';

import { prisma } from '@/gateways/prismaClient';
import { parseTestDatabaseConnection } from '@/helpers/testDatabase';

const assertTestDatabase = async (): Promise<void> => {
  const connection = parseTestDatabaseConnection(process.env.DATABASE_URL_TEST);
  if (connection === null || process.env.DATABASE_URL !== connection.url) {
    throw new Error('DB テストの接続先が不正です');
  }

  const [database] = await prisma.$queryRaw<{ name: string }[]>`
    SELECT current_database() AS name
  `;
  if (database?.name !== connection.databaseName) {
    throw new Error('DB テストが指定された database に接続していません');
  }
};

beforeAll(assertTestDatabase);

afterEach(async () => {
  await assertTestDatabase();
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename != '_prisma_migrations'
  `;

  if (tables.length === 0) {
    return;
  }

  const names = tables.map((table) => `"public"."${table.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`);
});
