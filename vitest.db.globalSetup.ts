import { execFileSync } from 'node:child_process';

import { isApplicationDatabase, parseTestDatabaseConnection } from '@/helpers/testDatabase';

// テスト用 database は compose の initdb で作られるだけでスキーマを持たない。
// 実行のたびに適用しておかないと、開発者が手順を1つ覚えていないと落ちる
export default function setup(): void {
  const connection = parseTestDatabaseConnection(process.env.DATABASE_URL_TEST);
  if (
    connection === null ||
    isApplicationDatabase({ applicationUrl: process.env.DATABASE_URL, connection })
  ) {
    throw new Error(
      'DATABASE_URL_TEST にはアプリ用とは異なるローカルの *_test database を指定してください'
    );
  }

  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: connection.url },
    stdio: 'inherit',
  });
}
