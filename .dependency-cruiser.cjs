/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      comment: 'import を循環させない',
      severity: 'error',
      from: {},
      to: {
        circular: true,
      },
    },
    {
      name: 'no-orphans',
      comment:
        'どこからも import されないファイルを残さない（テスト、型定義、App Router の規約ファイルを除く）',
      severity: 'warn',
      from: {
        orphan: true,
        pathNot: [
          '\\.(test|spec)\\.(ts|tsx)$',
          '\\.d\\.ts$',
          'src/app/.*(layout|page|loading|error|not-found|template|default)\\.tsx$',
        ],
      },
      to: {},
    },
    {
      name: 'no-shared-components-depend-on-features',
      comment:
        'shared-components から features を import しない。shared-components は、ドメインに頼らず機能をまたいで使う部品であるため',
      severity: 'error',
      from: {
        path: '^src/shared-components/',
      },
      to: {
        path: '^src/features/',
      },
    },
    {
      name: 'no-entities-depend-on-other-layers',
      comment:
        'entities からほかの層を import しない。entities はデータの構造だけを定める層であるため',
      severity: 'error',
      from: {
        path: '^src/entities/',
      },
      to: {
        path: '^src/(api|app|controllers|features|shared-components|gateways|helpers|presenters|usecases)/',
      },
    },
    {
      name: 'no-gateways-depend-on-non-entities',
      comment:
        'gateways が使えるのは entities と、usecase が定めた型（usecases/<concept>/gateways/）、ライブラリの設定（helpers/<name>Client.ts）だけ。helpers をすべて禁じると、設定済みのライブラリを gateway から使えなくなるため、Client だけを許す（docs/rules/dependency-policy.md）',
      severity: 'error',
      from: {
        path: '^src/gateways/',
      },
      to: {
        path: '^src/(api|app|controllers|features|shared-components|presenters|helpers|usecases)/',
        pathNot: '^src/helpers/[^/]*Client\\.ts$|^src/usecases/[^/]+/gateways/',
      },
    },
    {
      name: 'no-presenters-depend-on-non-entities',
      comment:
        'presenters が使えるのは entities と、usecase が定めた型（usecases/<concept>/presenters/）だけ',
      severity: 'error',
      from: {
        path: '^src/presenters/',
      },
      to: {
        path: '^src/(api|app|controllers|features|shared-components|gateways|helpers|usecases)/',
        pathNot: '^src/usecases/[^/]+/presenters/',
      },
    },
    {
      name: 'no-helpers-depend-on-other-layers',
      comment:
        'helpers から app・features・shared-components・entities・gateways・presenters を import しない。helpers は、ドメインに頼らない共通の処理とライブラリの設定を置く層であるため',
      severity: 'error',
      from: {
        path: '^src/helpers/',
      },
      to: {
        path: '^src/(app|features|shared-components|entities|gateways|presenters)/',
      },
    },
    {
      name: 'no-stores-depend-on-non-entities',
      comment:
        'stores が使えるのは entities だけ。サーバーのデータが要る状態は、store ではなく TanStack Query に置く（stores.md）',
      severity: 'error',
      from: {
        path: '^src/stores/',
      },
      to: {
        path: '^src/(api|app|controllers|features|shared-components|gateways|presenters|helpers|usecases)/',
      },
    },
    {
      name: 'zod-only-in-entities-gateways-and-endpoints',
      comment:
        'zod を使えるのは entities、gateways、エンドポイントの定義とそのテストだけ。外から来るデータの検証を、この 3 か所に限るため。src/api/client.test.ts は、特定の概念に頼らないよう自前のエンドポイントを定めるので使える',
      severity: 'error',
      from: {
        path: '^src/',
        pathNot:
          '^src/(entities|gateways)/|^src/api/(endpoint(\\.test)?|client\\.test|[^/]+/endpoints(\\.test)?)\\.ts$',
      },
      to: {
        path: '(^|/)node_modules/zod/',
      },
    },
    {
      name: 'route-handlers-call-controllers-only',
      comment:
        'Route Handler（src/app/**/route.ts）が import できるのは controllers だけ。Route Handler は、controller の関数を HTTP メソッドの名前で書き出すだけにする（controllers.md）',
      severity: 'error',
      from: {
        path: '^src/app/.*/route\\.ts$',
      },
      to: {
        path: '^(src|packages)/',
        pathNot: '^src/controllers/',
      },
    },
    {
      name: 'features-must-not-depend-on-server-layers',
      comment:
        'app・features・shared-components から controllers・usecases・gateways・presenters を import しない（Route Handler を除く）。Prisma などのサーバー専用のコードが、画面のバンドルに入るため',
      severity: 'error',
      from: {
        path: '^src/(app|features|shared-components)/',
        pathNot: '^src/app/.*/route\\.ts$',
      },
      to: {
        path: '^src/(controllers|usecases|gateways|presenters)/',
      },
    },
    {
      name: 'api-depends-on-entities-only',
      comment: 'src/api/ が使えるのは entities だけ（api.md）',
      severity: 'error',
      from: {
        path: '^src/api/',
      },
      to: {
        path: '^(src|packages)/',
        pathNot: '^src/(api|entities)/',
      },
    },
    {
      name: 'endpoints-must-not-depend-on-browser-code',
      comment:
        'エンドポイントの定義（src/api/<concept>/endpoints.ts）が src/api/ の中で使えるのは endpoint.ts だけ。定義はサーバーからも import されるため、queries や mutations などの画面用のコードに依存できない',
      severity: 'error',
      from: {
        path: '^src/api/[^/]+/endpoints\\.ts$',
      },
      to: {
        path: '^src/api/',
        pathNot: '^src/api/endpoint\\.ts$',
      },
    },
    {
      name: 'api-helpers-stay-inside-api',
      comment: 'src/api/endpoint.ts と src/api/client.ts は、src/api/ の中からだけ使う（api.md）',
      severity: 'error',
      from: {
        path: '^src/',
        pathNot: '^src/api/',
      },
      to: {
        path: '^src/api/(endpoint|client)\\.ts$',
      },
    },
    {
      name: 'controllers-use-endpoint-definitions-only',
      comment: 'controllers が src/api/ から使えるのは、エンドポイントの定義（endpoints.ts）だけ',
      severity: 'error',
      from: {
        path: '^src/controllers/',
      },
      to: {
        path: '^src/api/',
        pathNot: '^src/api/[^/]+/endpoints\\.ts$',
      },
    },
    {
      name: 'only-controllers-use-endpoints',
      comment:
        'usecases・gateways・presenters から src/api/ を import しない。サーバーの層で src/api/ を使えるのは controllers だけ',
      severity: 'error',
      from: {
        path: '^src/(usecases|gateways|presenters)/',
      },
      to: {
        path: '^src/api/',
      },
    },
    {
      name: 'usecases-must-not-depend-on-implementations',
      comment:
        'usecases から api・app・controllers・features・shared-components・gateways・presenters・stores を import しない。gateway と presenter は、実装ではなく usecases/<concept>/ に置いた型を介して使う',
      severity: 'error',
      from: {
        path: '^src/usecases/',
      },
      to: {
        path: '^src/(api|app|controllers|features|shared-components|gateways|presenters|stores)/',
      },
    },
    {
      name: 'only-gateways-use-database',
      comment:
        'Prisma のクライアント（src/gateways/prismaClient.ts と prisma/generated/）を import できるのは gateways だけ。DB のテスト（*.db.test.ts）は、行を用意するために直接使える',
      severity: 'error',
      from: {
        path: '^src/',
        pathNot: '^src/gateways/|\\.db\\.test\\.ts$',
      },
      to: {
        path: '^src/gateways/prismaClient\\.ts$|^prisma/generated/',
      },
    },
    {
      name: 'no-packages-depend-on-app',
      comment:
        'packages/ から src/ を import しない。packages/ui はアプリの外でも使える部品の置き場であり、アプリの層に依存すると使い回せなくなるため',
      severity: 'error',
      from: {
        path: '^packages/',
      },
      to: {
        path: '^src/',
      },
    },
    {
      name: 'no-internal-cross-access',
      comment:
        'internal/ の中のファイルは、その直接の親のディレクトリからだけ import する。internal/ は実装の詳細であり、親の外に漏らさないため（docs/rules/dependency-policy.md）',
      severity: 'error',
      // $1 が参照できるのは from.path のキャプチャグループだけ（dependency-cruiser の group matching）。
      // from に path を置かないと後方参照が解決されず、直接の親からの import まで違反になる
      from: {
        path: '^(.+?)/[^/]+$',
        pathNot: '(^|/)internal/',
      },
      to: {
        path: '(^|/)internal/',
        pathNot: '^$1/internal/',
      },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules|prisma/generated',
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
  },
};
