const maximumDatabaseNameLength = 63;

type TestDatabaseConnection = {
  readonly databaseName: string;
  readonly url: string;
};

// このテンプレートの DB テストは Compose または CI のローカル PostgreSQL に限定する。
// 接続先を上書きできるクエリ文字列も許可せず、誤った接続先を破壊しないようにする。
export const parseTestDatabaseConnection = (
  value: string | undefined
): null | TestDatabaseConnection => {
  if (typeof value !== 'string' || !URL.canParse(value)) {
    return null;
  }

  const parsed = new URL(value);
  const databaseName = parsed.pathname.slice(1);
  const isLocal = ['127.0.0.1', '[::1]', 'localhost'].includes(parsed.hostname);
  const isPostgresql = ['postgres:', 'postgresql:'].includes(parsed.protocol);
  if (
    !isLocal ||
    !isPostgresql ||
    databaseName.length > maximumDatabaseNameLength ||
    !/^[a-zA-Z0-9_]+_test$/.test(databaseName) ||
    parsed.search !== '' ||
    parsed.hash !== ''
  ) {
    return null;
  }

  return { databaseName, url: value };
};

export const isApplicationDatabase = ({
  applicationUrl,
  connection,
}: {
  readonly applicationUrl: string | undefined;
  readonly connection: TestDatabaseConnection;
}): boolean =>
  typeof applicationUrl === 'string' &&
  URL.canParse(applicationUrl) &&
  new URL(applicationUrl).pathname === `/${connection.databaseName}`;
