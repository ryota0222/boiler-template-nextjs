import 'dotenv/config';
import react from '@vitejs/plugin-react';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { searchForWorkspaceRoot } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
const dirname =
  typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));

// generator のテストは写した先で tsc・ESLint・Vitest を実行するため、1 件に数分かかる
const generatorTestTimeoutMilliseconds = 600_000;

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      '@prisma-client': resolve(__dirname, './prisma/generated/client'),
    },
  },
  server: {
    fs: {
      // generator のテストはプロジェクトを一時ディレクトリに写し、node_modules の中身を元のものへのシンボリックリンクにする。
      // Vite は依存を実体のパスで配信し、既定ではワークスペースの外を配信しないため、storybook が依存を読めるよう実体の側も許す
      allow: [
        searchForWorkspaceRoot(dirname),
        searchForWorkspaceRoot(realpathSync(resolve(dirname, 'node_modules', '.pnpm'))),
      ],
    },
  },
  test: {
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**/*.{ts,tsx}', 'packages/*/src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'packages/*/src/**/*.test.{ts,tsx}',
        'packages/*/src/**/*.stories.tsx',
        'src/app/**/layout.tsx',
        'src/app/**/page.tsx',
        'src/app/**/loading.tsx',
        'src/app/**/error.tsx',
        'src/app/**/not-found.tsx',
      ],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'jsdom',
          setupFiles: ['./vitest.setup.ts'],
          include: [
            'src/**/*.test.{ts,tsx}',
            'packages/*/src/**/*.test.{ts,tsx}',
            'eslint-rules/**/*.test.ts',
            'hooks/**/*.test.ts',
          ],
          exclude: [...configDefaults.exclude, 'src/gateways/**/*.db.test.ts'],
        },
      },
      {
        extends: true,
        plugins: [
          // The plugin will run tests for the stories defined in your Storybook config
          // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
          storybookTest({
            configDir: path.join(dirname, '.storybook'),
          }),
        ],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [
              {
                browser: 'chromium',
              },
            ],
          },
        },
      },
      {
        extends: true,
        test: {
          name: 'db',
          environment: 'node',
          globalSetup: ['./vitest.db.globalSetup.ts'],
          setupFiles: ['./vitest.db.setup.ts'],
          include: ['src/gateways/**/*.db.test.ts'],
          fileParallelism: false,
          env: {
            DATABASE_URL: process.env['DATABASE_URL_TEST'],
          },
        },
      },
      {
        extends: true,
        resolve: {
          alias: {
            '@generators': resolve(dirname, 'generators'),
          },
        },
        test: {
          name: 'generators',
          environment: 'node',
          include: ['generators/**/*.generators.test.ts'],
          testTimeout: generatorTestTimeoutMilliseconds,
          hookTimeout: generatorTestTimeoutMilliseconds,
        },
      },
    ],
  },
});
