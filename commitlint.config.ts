import type { UserConfig } from '@commitlint/types';

const config: UserConfig = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore'],
    ],
    'type-empty': [2, 'never'],
    'subject-empty': [2, 'never'],
    'subject-full-stop': [2, 'never', '.'],
    'subject-case': [0],
    'header-max-length': [2, 'always', 100],
    'body-max-line-length': [2, 'always', 200],
    'footer-max-line-length': [2, 'always', 200],
    'body-required-for-fix': [2, 'always'],
    // subject-full-stop は 1 つの文字列しか指定できず、日本語の句点を見ないため
    'subject-no-japanese-full-stop': [2, 'always'],
  },
  plugins: [
    {
      rules: {
        'body-required-for-fix': ({ type, body }) => {
          if (type === 'fix' && !body) {
            return [false, 'fix のコミットには、バグが起きた理由を本文（body）に書いてください'];
          }
          return [true];
        },
        'subject-no-japanese-full-stop': ({ subject }) => {
          if (subject?.endsWith('。') === true) {
            return [false, '件名の末尾に句点（。）を付けないでください'];
          }
          return [true];
        },
      },
    },
  ],
};

export default config;
