import { describe, expect, it } from 'vitest';

import { isApplicationDatabase, parseTestDatabaseConnection } from '@/helpers/testDatabase';

const missingConfiguration: { readonly value?: string } = {};
const testUrl = 'postgresql://localhost:5432/app_test';

describe('parseTestDatabaseConnection', () => {
  it('ローカルのテスト用 database を渡した場合、接続先を返すこと', () => {
    const actual = parseTestDatabaseConnection(testUrl);

    const expected = { databaseName: 'app_test', url: testUrl };
    expect(actual).toEqual(expected);
  });

  it.each([
    missingConfiguration.value,
    '',
    'invalid',
    'postgresql://localhost:5432/app',
    'postgresql://database.example:5432/app_test',
    'postgresql://localhost:5432/app_test?host=database.example',
    'https://localhost/app_test',
    `postgresql://localhost:5432/${'a'.repeat(64)}_test`,
  ])('安全ではない接続先 %s を渡した場合、拒否すること', (value) => {
    const actual = parseTestDatabaseConnection(value);

    const expected = null;
    expect(actual).toBe(expected);
  });
});

describe('isApplicationDatabase', () => {
  it('アプリ用とテスト用の database 名が同じ場合、拒否すること', () => {
    const actual = isApplicationDatabase({
      applicationUrl: 'postgresql://127.0.0.1:5432/app_test',
      connection: { databaseName: 'app_test', url: testUrl },
    });

    const expected = true;
    expect(actual).toBe(expected);
  });

  it('アプリ用とテスト用の database 名が異なる場合、許可すること', () => {
    const actual = isApplicationDatabase({
      applicationUrl: 'postgresql://localhost:5432/app',
      connection: { databaseName: 'app_test', url: testUrl },
    });

    const expected = false;
    expect(actual).toBe(expected);
  });
});
