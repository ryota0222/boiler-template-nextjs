import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

const sandbox = mkdtempSync(join(realpathSync(tmpdir()), 'hook test '));
const root = join(sandbox, 'project');
const cwd = join(root, 'src');
const bin = join(root, 'node_modules/.bin');
const runner = join(root, 'hooks/handle-event.mjs');
const worktrees = [join(root, '.claude/worktrees/inside'), join(sandbox, 'outside')];

// pre-commit から起動された場合も、テスト用リポジトリだけを操作する。
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))
);
const git = (args: string[]): void => {
  execFileSync('git', args, { cwd: root, env });
};

beforeAll(() => {
  mkdirSync(join(root, 'hooks'), { recursive: true });
  for (const file of ['checks.mjs', 'handle-event.mjs']) {
    copyFileSync(join(import.meta.dirname, file), join(root, 'hooks', file));
  }
  git(['init', '--quiet']);
  git([
    '-c',
    'user.name=test',
    '-c',
    'user.email=test@example.com',
    'commit',
    '--allow-empty',
    '-m',
    'test',
  ]);
  for (const dir of worktrees) {
    git(['worktree', 'add', '--quiet', '--detach', dir]);
  }
  for (const dir of [root, ...worktrees]) {
    const binaries = join(dir, 'node_modules/.bin');
    mkdirSync(join(dir, 'src/helpers'), { recursive: true });
    mkdirSync(binaries, { recursive: true });
    writeFileSync(join(dir, 'src/helpers/theme.ts'), 'isConfigured: false');
    writeFileSync(join(dir, 'src/page.md'), 'test');
    for (const [name, code] of Object.entries({ gitleaks: 7, secretlint: 1 })) {
      const script = `#!/usr/bin/env node\nprocess.exit(${code});\n`;
      writeFileSync(join(binaries, name), script, { mode: 0o755 });
    }
  }
});

afterAll(() => rmSync(sandbox, { force: true, recursive: true }));

const invoke = (event: Record<string, unknown>): unknown => {
  const input = JSON.stringify({ cwd, ...event });
  const output = execFileSync(process.execPath, [runner], {
    cwd,
    encoding: 'utf8',
    env: { ...env, PATH: `${bin}${delimiter}${process.env.PATH ?? ''}` },
    input,
  });
  return output === '' ? null : JSON.parse(output);
};

const denial = {
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny' },
};

it('プロンプトを拒否した場合、入力内容を返さないこと', () => {
  const prompt = 'private text';

  const actual = invoke({ hook_event_name: 'UserPromptSubmit', prompt });

  const expected = { decision: 'block', reason: expect.not.stringContaining(prompt) };
  expect(actual).toEqual(expected);
});

it.each(['Edit', 'Write'])('Claude Code の %s でテーマ未設定の画面編集を拒否すること', (tool) => {
  const toolInput = { file_path: join(cwd, 'page.tsx') };

  const actual = invoke({ hook_event_name: 'PreToolUse', tool_input: toolInput, tool_name: tool });

  expect(actual).toMatchObject(denial);
});

it('作業ディレクトリからの相対パスでテーマ自体を編集できること', () => {
  const actual = invoke({
    hook_event_name: 'PreToolUse',
    tool_input: { file_path: 'helpers/theme.ts' },
    tool_name: 'Edit',
  });

  expect(actual).toBeNull();
});

const patch = {
  tool_input: {
    command: '*** Add File: ../docs.md\n*** Update File: ../old.md\n*** Move to: page.md',
  },
  tool_name: 'apply_patch',
};

it('Codex の複数ファイルのパッチで移動先が src 配下の場合、編集を拒否すること', () => {
  const actual = invoke({ ...patch, hook_event_name: 'PreToolUse' });

  expect(actual).toMatchObject(denial);
});

it('Codex のパッチで移動後に移動先を検査すること', () => {
  const actual = invoke({ ...patch, hook_event_name: 'PostToolUse' });

  const expected = {
    hookSpecificOutput: {
      additionalContext: expect.stringContaining('page.md'),
      hookEventName: 'PostToolUse',
    },
  };
  expect(actual).toEqual(expected);
});

it.each(worktrees)('作業ツリー %s のテーマ設定に従って編集を拒否すること', (dir) => {
  const actual = invoke({
    cwd: join(dir, 'src'),
    hook_event_name: 'PreToolUse',
    tool_input: { file_path: 'page.tsx' },
    tool_name: 'Write',
  });

  expect(actual).toMatchObject(denial);
});

it.each(worktrees)('別の作業ツリー %s にあるファイルも検査すること', (dir) => {
  const path = join(dir, 'src/page.md');

  const actual = invoke({
    hook_event_name: 'PostToolUse',
    tool_input: { file_path: path },
    tool_name: 'Edit',
  });

  const expected = { hookSpecificOutput: { additionalContext: expect.stringContaining(path) } };
  expect(actual).toMatchObject(expected);
});

it('登録されていない外部ディレクトリは検査しないこと', () => {
  const path = join(sandbox, 'unrelated.md');
  writeFileSync(path, 'test');

  const actual = invoke({
    hook_event_name: 'PostToolUse',
    tool_input: { file_path: path },
    tool_name: 'Edit',
  });

  expect(actual).toBeNull();
});

it('Git のプッシュで機密情報を検出した場合、操作を拒否すること', () => {
  const actual = invoke({
    hook_event_name: 'PreToolUse',
    tool_input: { command: 'git push' },
    tool_name: 'Bash',
  });

  expect(actual).toMatchObject(denial);
});

it('TypeScript の変更がない場合、終了時に何も返さないこと', () => {
  writeFileSync(join(root, '.gitignore'), 'src/helpers/theme.ts\n');

  const actual = invoke({ hook_event_name: 'Stop', stop_hook_active: false });

  expect(actual).toBeNull();
});
