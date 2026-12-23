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
const hasFile = (): boolean => true;
const longDiagnostic = (tool: string): typeof ok =>
  tool === 'pnpm' ? { ...ok, status: 1, stderr: 'x'.repeat(13_000) } : ok;
const worktree = '/repo/.claude/worktrees/feature';
const rootBinary = '/repo/node_modules/.bin/secretlint';
const hasRootBinaryOnly = (file: string): boolean =>
  !file.endsWith('secretlint') || file === rootBinary;
const hasNoSecretlint = (file: string): boolean => !file.endsWith('secretlint');

describe('エージェント共通の検査', () => {
  it('プロンプトから機密情報を検出した場合、内容を含めずに送信を止めること', () => {
    const run = (): typeof ok => ({ ...ok, status: 1, stderr: 'private' });

    const actual = checkPrompt({ cwd, prompt: 'private' }, { exists: hasFile, run });

    const expected = { blocked: true, message: expect.not.stringContaining('private') };
    expect(actual).toEqual(expected);
  });

  it.each([
    { expected: true, path: '/repo/src/app/page.tsx' },
    { expected: false, path: '/repo/src/helpers/theme.ts' },
  ])('テーマ未設定で $path の編集拒否が $expected になること', ({ expected, path }) => {
    const dependencies = {
      exists: (file: string) => !file.endsWith('.template-dev'),
      read: () => 'isConfigured: false',
    };

    const actual = checkTheme({ cwd, files: [path] }, dependencies).blocked;

    expect(actual).toBe(expected);
  });

  it('TypeScript の編集後に機密情報検査と静的検査、テストを実行すること', () => {
    const run = vi.fn(() => ok);

    checkEditedFiles({ groups, root: cwd }, { exists: hasFile, run });

    expect(run).toHaveBeenCalledTimes(4);
  });

  it('後続ファイルの機密情報を長い診断より優先し、検出内容を返さないこと', () => {
    const edits = new Map([[cwd, ['/repo/src/page.ts', '/repo/notes.md']]]);
    const run = (...[tool, parameters]: [string, string[]]): typeof ok => {
      if (tool !== 'pnpm' && parameters[0] === './src/page.ts') {
        return ok;
      }
      return { ...ok, status: 1, stderr: 'private'.repeat(2000) };
    };

    const actual = checkEditedFiles({ groups: edits, root: cwd }, { exists: hasFile, run }).message;

    const expected = [
      'secretlint: /repo/notes.md を確認してください。',
      'ESLint: ./src/page.ts',
      'Prettier: ./src/page.ts',
      'Vitest: ./src/page.ts',
    ].join('\n\n');
    expect(actual).toBe(expected);
  });

  it('診断が長い場合も先頭のツールだけで表示枠を使い切らないこと', () => {
    const actual = checkEditedFiles(
      { groups, root: cwd },
      { exists: hasFile, run: longDiagnostic }
    ).message;

    const expected = /ESLint.*Prettier.*Vitest/su;
    expect(actual).toMatch(expected);
  });

  it('複数ファイルの診断が長い場合、全体を一万文字未満に収めること', () => {
    const edits = new Map([[cwd, ['/repo/src/one.ts', '/repo/src/two.ts']]]);

    const actual = checkEditedFiles(
      { groups: edits, root: cwd },
      { exists: hasFile, run: longDiagnostic }
    ).message.length;

    const expected = 10_000;
    expect(actual).toBeLessThan(expected);
  });

  it('作業ツリーに secretlint がない場合、セッションのルートの secretlint で編集後に検査すること', () => {
    const edits = new Map([[worktree, [`${worktree}/notes.md`]]]);
    const run = vi.fn((): typeof ok => ({ ...ok, status: 1 }));

    const actual = checkEditedFiles(
      { groups: edits, root: cwd },
      { exists: hasRootBinaryOnly, run }
    );

    const expected = { blocked: true, message: expect.stringContaining('secretlint') };
    expect(actual).toEqual(expected);
    expect(run).toHaveBeenCalledWith(
      rootBinary,
      ['./notes.md'],
      expect.objectContaining({ cwd: worktree })
    );
  });

  it('secretlint が見つからない場合、編集後の検査を省略したことを止めずに知らせること', () => {
    const edits = new Map([[worktree, [`${worktree}/notes.md`]]]);

    const actual = checkEditedFiles(
      { groups: edits, root: cwd },
      { exists: hasNoSecretlint, run: vi.fn() }
    );

    const expected = { blocked: false, message: expect.stringContaining('pnpm install') };
    expect(actual).toEqual(expected);
  });

  it('作業ツリーに secretlint がない場合、セッションのルートの secretlint でプロンプトを検査すること', () => {
    const run = vi.fn((): typeof ok => ({ ...ok, status: 1 }));

    const actual = checkPrompt(
      { cwd: worktree, prompt: 'private', root: cwd },
      { exists: hasRootBinaryOnly, run }
    );

    expect(actual.blocked).toBe(true);
    expect(run).toHaveBeenCalledWith(
      rootBinary,
      expect.any(Array),
      expect.objectContaining({ cwd: worktree })
    );
  });

  it('secretlint が見つからない場合、プロンプトの検査を省略したことを止めずに知らせること', () => {
    const actual = checkPrompt(
      { cwd: worktree, prompt: 'private', root: cwd },
      { exists: hasNoSecretlint, run: vi.fn() }
    );

    const expected = { blocked: false, message: expect.stringContaining('pnpm install') };
    expect(actual).toEqual(expected);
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
  ])('初回のみ終了を止めること ($stopHookActive)', ({ expected, stopHookActive }) => {
    const run = (...[tool, parameters]: [string, string[]]): typeof ok => {
      if (tool === 'git' && parameters[0] === 'status') {
        return { ...ok, stdout: ' M src/page.ts\n' };
      }
      if (tool === 'git' && parameters[0] === 'rev-parse') {
        return { ...ok, stdout: '.git/hook-test-hash\n' };
      }
      return tool === 'pnpm' ? { ...ok, status: 1, stderr: 'failure' } : ok;
    };

    const actual = checkStop({ cwd, stopHookActive }, { exists: () => false, run });

    const message = expect.stringContaining('failure');
    expect(actual).toEqual({ blocked: expected, message });
  });
});
