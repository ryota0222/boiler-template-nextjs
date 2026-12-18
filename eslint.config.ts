import eslint from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import checkFile from 'eslint-plugin-check-file';
import perfectionist from 'eslint-plugin-perfectionist';
import playwright from 'eslint-plugin-playwright';
import storybook from 'eslint-plugin-storybook';
import unicorn from 'eslint-plugin-unicorn';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import noNestedIf from './eslint-rules/noNestedIf.js';

// フック本体は Node.js が直接実行する ESM。型注釈やアプリのパスエイリアスは使わない。
const hookScripts = ['hooks/**/*.mjs'];

export default defineConfig(
  eslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
    ignores: hookScripts,
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
  },
  {
    files: hookScripts,
    languageOptions: {
      parser: tseslint.parser,
      globals: { console: 'readonly', process: 'readonly' },
    },
    rules: {
      curly: ['error', 'all'],
      eqeqeq: ['error', 'always'],
      'no-implicit-coercion': 'error',
      'prefer-const': 'error',
    },
  },
  perfectionist.configs['recommended-natural'],
  ...storybook.configs['flat/recommended'].map((config) =>
    Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined))
  ),
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    plugins: {
      local: { rules: { 'no-nested-if': noNestedIf } },
    },
  },
  {
    ignores: [
      'node_modules/',
      '.next/',
      'dist/',
      'coverage/',
      '*.config.ts',
      '*.config.mjs',
      '*.cjs',
      '.agents/skills/**/*.mjs',
    ],
  },
  {
    plugins: { '@next/next': nextPlugin },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
    },
  },
  {
    ignores: hookScripts,
    plugins: { unicorn },
    rules: {
      ...unicorn.configs.recommended.rules,
      'unicorn/filename-case': 'off',
      'unicorn/prevent-abbreviations': 'off',
      'unicorn/no-null': 'off',
      // unicorn 79 から、if で早く return したあとに return が続く形も三項演算子にするよう求める。
      // Result は if (!result.ok) で絞って早く返す決まり（coding-standards.md）のため、この規則は使わない
      'unicorn/prefer-ternary': 'off',
    },
  },
  {
    ignores: hookScripts,
    rules: {
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/explicit-function-return-type': [
        'error',
        {
          allowExpressions: true,
          allowConciseArrowFunctionExpressionsStartingWithVoid: true,
        },
      ],
      '@typescript-eslint/naming-convention': [
        'error',
        {
          format: ['camelCase', 'PascalCase'],
          selector: ['variable', 'function'],
        },
        {
          format: ['camelCase'],
          selector: ['parameter'],
        },
        {
          format: ['camelCase'],
          leadingUnderscore: 'allow',
          modifiers: ['unused'],
          selector: 'parameter',
        },
        {
          format: ['PascalCase'],
          selector: ['typeLike'],
        },
      ],
      '@typescript-eslint/no-magic-numbers': [
        'error',
        {
          enforceConst: true,
          ignoreEnums: true,
          ignoreNumericLiteralTypes: true,
          ignoreReadonlyClassProperties: true,
          ignoreTypeIndexes: true,
          ignore: [0, 1, -1],
        },
      ],
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/strict-boolean-expressions': [
        'error',
        {
          allowAny: false,
          allowNullableBoolean: false,
          allowNullableEnum: false,
          allowNullableNumber: false,
          allowNullableObject: false,
          allowNullableString: false,
          allowNumber: false,
          allowRuleToRunWithoutStrictNullChecksIKnowWhatIAmDoing: false,
          allowString: false,
        },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      'brace-style': ['error', '1tbs'],
      complexity: ['error', { max: 10 }],
      curly: ['error', 'all'],
      eqeqeq: ['error', 'always'],
      'func-style': ['error', 'expression'],
      'id-length': ['error', { exceptionPatterns: ['_'] }],
      'local/no-nested-if': 'error',
      'max-depth': ['error', { max: 2 }],
      'max-params': ['error', { max: 1 }],
      'no-console': 'error',
      'no-undefined': 'error',
      'no-implicit-coercion': 'error',
      'no-inline-comments': 'error',
      'no-underscore-dangle': 'error',
      'one-var': ['error', 'never'],
      'prefer-template': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['./*', '../*'],
              message: '相対パスではなく @/ エイリアスを使用してください',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          message: 'オプショナル引数は禁止です。引数は常に必須にしてください',
          selector:
            'FunctionDeclaration > Identifier[optional=true], ArrowFunctionExpression > Identifier[optional=true], TSParameterProperty[parameter.optional=true]',
        },
        {
          message: 'オプショナル引数は禁止です。引数は常に必須にしてください',
          selector:
            ':matches(FunctionDeclaration, FunctionExpression, ArrowFunctionExpression) > :matches(Identifier[optional=true], AssignmentPattern)',
        },
      ],
    },
  },
  {
    plugins: { 'check-file': checkFile },
    rules: {
      'check-file/filename-blocklist': [
        'error',
        {
          '**/*.spec.ts': '*.test.ts を使用してください',
          '**/*.spec.tsx': '*.test.tsx を使用してください',
        },
      ],
      'check-file/filename-naming-convention': [
        'error',
        { '**/*.ts': 'CAMEL_CASE', '**/*.tsx': 'PASCAL_CASE' },
        { ignoreMiddleExtensions: true },
      ],
      // App Router の動的セグメント（[id] など）は kebab-case に適合しないため、
      // プラグインがこの用途に用意している専用の値を使う
      'check-file/folder-naming-convention': [
        'error',
        {
          'src/!(app)/**/': 'KEBAB_CASE',
          'src/app/**/': 'NEXT_JS_APP_ROUTER_CASE',
        },
      ],
    },
  },
  {
    files: ['src/app/**/{layout,page,loading,error,not-found,template,default}.tsx'],
    rules: {
      'check-file/filename-naming-convention': 'off',
      '@typescript-eslint/naming-convention': 'off',
      'max-params': 'off',
    },
  },
  {
    files: ['src/shared-components/**/*.tsx', 'src/features/**/*.tsx'],
    rules: {
      'max-params': ['error', { max: 1 }],
    },
  },
  {
    // queryOptions / mutationOptions の戻り値はライブラリが生成するジェネリック型で手書きできない。
    // また onMutate / onError / onSettled は引数の数と順序がライブラリ側で固定されている
    files: ['src/api/**/queries.ts', 'src/api/**/mutations.ts'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'off',
      'max-params': 'off',
    },
  },
  {
    files: ['**/*.tsx'],
    rules: {
      'max-lines-per-function': ['error', { max: 150, skipBlankLines: true, skipComments: true }],
      'no-restricted-syntax': [
        'error',
        {
          message: 'オプショナル引数は禁止です。引数は常に必須にしてください',
          selector:
            'FunctionDeclaration > Identifier[optional=true], ArrowFunctionExpression > Identifier[optional=true], TSParameterProperty[parameter.optional=true]',
        },
        {
          message: 'オプショナル引数は禁止です。引数は常に必須にしてください',
          selector:
            ':matches(FunctionDeclaration, FunctionExpression, ArrowFunctionExpression) > :matches(Identifier[optional=true], AssignmentPattern)',
        },
        {
          message:
            'TSX内で data-* 属性は使用禁止です。セマンティックな要素やロールを使用してください',
          selector: 'JSXAttribute[name.name=/^data-/]',
        },
        {
          message: 'propsのスプレッド展開は禁止です。必要なpropsを明示的に渡してください',
          selector: 'JSXSpreadAttribute',
        },
      ],
    },
  },
  {
    // Storybook のデコレーター第一引数は <Story /> という形で JSX 要素として描画される。
    // JSX は小文字始まりの識別子を組み込みHTML要素とみなすため、この引数は PascalCase でなければならない
    files: ['.storybook/**/*.tsx', 'src/**/*.stories.tsx', 'packages/*/src/**/*.stories.tsx'],
    rules: {
      '@typescript-eslint/naming-convention': [
        'error',
        {
          format: ['camelCase', 'PascalCase'],
          selector: ['variable', 'function'],
        },
        {
          format: ['camelCase', 'PascalCase'],
          selector: ['parameter'],
        },
        {
          format: ['camelCase'],
          leadingUnderscore: 'allow',
          modifiers: ['unused'],
          selector: 'parameter',
        },
        {
          format: ['PascalCase'],
          selector: ['typeLike'],
        },
      ],
    },
  },
  {
    files: [
      'src/**/*.test.{ts,tsx}',
      'packages/*/src/**/*.test.{ts,tsx}',
      'generators/**/*.test.ts',
      'hooks/**/*.test.ts',
    ],
    rules: {
      'check-file/filename-naming-convention': [
        'error',
        { '**/*.ts': 'CAMEL_CASE', '**/*.tsx': 'CAMEL_CASE' },
        { ignoreMiddleExtensions: true },
      ],
      '@typescript-eslint/consistent-type-assertions': 'off',
      '@typescript-eslint/no-magic-numbers': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/strict-boolean-expressions': 'off',
      '@typescript-eslint/switch-exhaustiveness-check': 'off',
      'max-lines-per-function': 'off',
      'no-console': 'off',
      // test-standards.md が Act の結果を actual、期待値を expected と命名することを必須にしており、
      // 真偽値を返すテストではこのルールと必ず衝突する。off にすると他の真偽値まで
      // 素通りするため、この2語だけを除外する
      'unicorn/consistent-boolean-name': ['error', { ignore: ['^actual$', '^expected$'] }],
      'unicorn/consistent-function-scoping': 'off',
    },
  },
  {
    // packages/ui は prototalk-enterprise の packages/ui を写したもので、写し元の ESLint の規則で整えてある。
    // 写し元から取り込み直すたびに書き換えずに済むよう、写し元が使わない規則だけをここで外す。
    // no-undefined は、属性を出さないときに undefined を渡す React の書き方と衝突する
    files: ['packages/ui/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
      'no-undefined': 'off',
      'unicorn/consistent-boolean-name': 'off',
      'unicorn/max-nested-calls': 'off',
      'unicorn/no-array-callback-reference': 'off',
      'unicorn/no-await-expression-member': 'off',
      'unicorn/no-non-function-verb-prefix': 'off',
      'unicorn/prefer-iterator-to-array': 'off',
    },
  },
  {
    // 色の生成スクリプトは結果を標準出力に出すことが役目のため
    files: ['packages/ui/scripts/**/*.ts'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    // エンドポイントの定義は usecase の操作と同じ動詞で <verb><Concept>Endpoint と名付ける（usecases.md）ため、
    // 動詞で始まる名前の値を関数とみなす規則と衝突する。defineEndpoint に渡す zod のスキーマは入れ子になるのが自然な形のため、
    // 呼び出しの深さの規則も外す
    files: ['src/api/**/*.ts'],
    rules: {
      'unicorn/max-nested-calls': 'off',
      'unicorn/no-non-function-verb-prefix': 'off',
    },
  },
  {
    // Mantine のテーマの vars（部品の CSS 変数を決める関数）は、引数の数と順序（theme, props）がライブラリ側で固定されている
    files: ['packages/ui/src/theme/**/*.ts'],
    rules: {
      'max-params': ['error', { max: 2 }],
    },
  },
  {
    // controller はエンドポイントの定義（<verb><Concept>Endpoint）を import して usecase に渡すため。
    // 動的な区切りを持つ Route Handler は Next.js が区切りの値を第 2 引数で渡すため、controller の関数だけ引数を 2 つまで許す
    files: ['src/controllers/**/*.ts'],
    rules: {
      'max-params': ['error', { max: 2 }],
      'unicorn/no-non-function-verb-prefix': 'off',
    },
  },
  {
    // usecase が定める gateway と presenter の型の置き場で、実装は src/gateways/ と src/presenters/ に置く（usecases.md）
    files: ['src/usecases/*/gateways/**/*.ts', 'src/usecases/*/presenters/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          message:
            'このディレクトリには型定義のみを配置できます。値定義（const/function/class）は実装の層に移動してください',
          selector:
            'ExportNamedDeclaration > :matches(VariableDeclaration, FunctionDeclaration, ClassDeclaration)',
        },
        {
          message: 'このディレクトリには型定義のみを配置できます',
          selector: 'ExportDefaultDeclaration',
        },
      ],
    },
  },
  {
    // queryOptions と mutationOptions は素のオブジェクトを返し、描画せずにテストできるようにするため、
    // src/api/ では React のフックを使わない。フックは features から呼ぶ（api.md）
    files: ['src/api/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              importNames: ['useMutation', 'useQuery', 'useQueryClient', 'useSuspenseQuery'],
              message:
                'src/api/ では React のフックを使わず、queryOptions と mutationOptions だけを定義してください',
              name: '@tanstack/react-query',
            },
          ],
          patterns: [
            {
              group: ['./*', '../*'],
              message: '相対パスではなく @/ エイリアスを使用してください',
            },
          ],
        },
      ],
    },
  },
  {
    // テスト名を対応するスクリプトに揃え、同じディレクトリの ESM を直接読み込む
    files: ['hooks/**/*.test.ts'],
    rules: {
      'check-file/filename-naming-convention': [
        'error',
        { '**/*.ts': 'KEBAB_CASE' },
        { ignoreMiddleExtensions: true },
      ],
      'no-restricted-imports': ['error', { patterns: ['../*'] }],
    },
  },
  {
    files: ['eslint-rules/**/*.ts'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    // "db" は DATABASE_URL / Vitest の db プロジェクト名 / *.db.test.ts という
    // glob パターンと表記を揃えるための意図的な省略であり、
    // unicorn/name-replacements の「database と綴るべき」という指摘は当たらない
    files: ['vitest.db.*.ts', 'src/gateways/**/*.db.test.ts'],
    rules: {
      'unicorn/name-replacements': 'off',
    },
  },
  {
    ...playwright.configs['flat/recommended'],
    files: ['e2e/**/*.test.ts'],
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      '@typescript-eslint/no-magic-numbers': 'off',
      'max-lines-per-function': 'off',
      // src のテストと同じ理由。test-standards.md が期待値を expected と命名することを
      // 必須にしており、真偽値を検査するテストではこのルールと必ず衝突する
      'unicorn/consistent-boolean-name': ['error', { ignore: ['^actual$', '^expected$'] }],
    },
  }
);
