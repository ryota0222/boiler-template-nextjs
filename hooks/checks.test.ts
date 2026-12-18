import { describe, expect, it, vi } from 'vitest';

import {
  checkEditedFiles,
  checkGitCommand,
  checkPrompt,
  checkStop,
  checkTheme,
} from './checks.mjs';

const cwd = '/repo';
const ok = { status: 0, stderr: '', stdout: '' };
const groups = new Map([[cwd, ['/repo/src/page.ts']]]);
const exists = (): boolean => true;

describe('エージェント共通の検査', () => {
  it('プロンプトから機密情報を検出した場合、内容を含めずに送信を止めること', () => {
    const run = (): typeof ok => ({ ...ok, status: 1, stderr: 'private' });

    const actual = checkPrompt({ cwd, prompt: 'private' }, { exists, run });

    const expected = { blocked: true, message: expect.not.stringContaining('private') };
    expect(actual).toEqual(expected);
  });

  it.each([
    { expected: true, path: '/repo/src/app/page.tsx' },
    { expected: false, path: '/repo/src/helpers/theme.ts' },
  ])('テーマ未設定の場合、$path の編集拒否が $expected になること', ({ expected, path }) => {
    const deps = {
      exists: (file: string) => !file.endsWith('.template-dev'),
      read: () => 'isConfigured: false',
    };

    const actual = checkTheme({ cwd, files: [path] }, deps).blocked;

    expect(actual).toBe(expected);
  });

  it('TypeScript の編集後に機密情報検査と静的検査、テストを実行すること', () => {
    const run = vi.fn(() => ok);

    checkEditedFiles(groups, { exists, run });

    expect(run).toHaveBeenCalledTimes(4);
  });

  it('後続ファイルの機密情報を長い診断より優先し、検出内容を返さないこと', () => {
    const edits = new Map([[cwd, ['/repo/src/page.ts', '/repo/notes.md']]]);
    const run = (...[tool, args]: [string, string[]]): typeof ok => {
      if (tool !== 'pnpm' && args[0] === './src/page.ts') {
        return ok;
      }
      return { ...ok, status: 1, stderr: 'private'.repeat(2000) };
    };

    const actual = checkEditedFiles(edits, { exists, run }).message;

    const expected = /^secretlint: .*notes\.md(?!.*private).*ESLint/su;
    expect(actual).toMatch(expected);
  });

  it('診断が長い場合も先頭のツールだけで表示枠を使い切らないこと', () => {
    const run = (tool: string): typeof ok =>
      tool === 'pnpm' ? { ...ok, status: 1, stderr: 'x'.repeat(13_000) } : ok;

    const actual = checkEditedFiles(groups, { exists, run }).message;

    const expected = /ESLint.*Prettier.*Vitest/su;
    expect(actual).toMatch(expected);
  });

  it('複数ファイルの診断が長い場合、全体を一万文字未満に収めること', () => {
    const edits = new Map([[cwd, ['/repo/src/one.ts', '/repo/src/two.ts']]]);
    const run = (tool: string): typeof ok =>
      tool === 'pnpm' ? { ...ok, status: 1, stderr: 'x'.repeat(13_000) } : ok;

    const actual = checkEditedFiles(edits, { exists, run }).message.length;

    const expected = 10_000;
    expect(actual).toBeLessThan(expected);
  });

  it('コミット時に Gitleaks が機密情報を検出した場合、操作を拒否すること', () => {
    const run = (): typeof ok => ({ ...ok, status: 7 });

    const actual = checkGitCommand({ command: 'git commit -m msg', cwd }, { run }).blocked;

    const expected = true;
    expect(actual).toBe(expected);
  });

  it('git status の場合、Gitleaks を実行しないこと', () => {
    const run = vi.fn(() => ok);

    checkGitCommand({ command: 'git status', cwd }, { run });

    expect(run).not.toHaveBeenCalled();
  });

  it('TypeScript の変更がない場合、終了時の検査を省略すること', () => {
    const run = vi.fn(() => ({ ...ok, stdout: ' M README.md\n' }));

    checkStop({ cwd }, { run });

    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each([
    { expected: true, stopHookActive: false },
    { expected: false, stopHookActive: true },
  ])('型検査が失敗した場合、終了を止めるのは初回だけであること ($stopHookActive)', ({
    expected,
    stopHookActive,
  }) => {
    const run = (...[tool, args]: [string, string[]]): typeof ok => {
      if (tool === 'git' && args[0] === 'status') {
        return { ...ok, stdout: ' M src/page.ts\n' };
      }
      if (tool === 'git' && args[0] === 'rev-parse') {
        return { ...ok, stdout: '.git/hook-test-hash\n' };
      }
      return tool === 'pnpm' ? { ...ok, status: 1, stderr: 'failure' } : ok;
    };

    const actual = checkStop({ cwd, stopHookActive }, { exists: () => false, run });

    const message = expect.stringContaining('failure');
    expect(actual).toEqual({ blocked: expected, message });
  });
});
