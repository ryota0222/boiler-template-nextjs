import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import nodePath from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

const temporaryRoot = realpathSync(tmpdir());
const sandbox = mkdtempSync(nodePath.join(temporaryRoot, 'hook test '));
const root = nodePath.join(sandbox, 'project');
const cwd = nodePath.join(root, 'src');
const bin = nodePath.join(root, 'node_modules/.bin');
const runner = nodePath.join(root, 'hooks/handle-event.mjs');
const worktrees = [
  nodePath.join(root, '.claude/worktrees/inside'),
  nodePath.join(sandbox, 'outside'),
];
// pnpm install を実行していない作業ツリー。
const withoutDependencies = nodePath.join(root, '.claude/worktrees/without-dependencies');

// pre-commit から起動された場合も、テスト用リポジトリだけを操作する。
const environment = { HOME: sandbox, NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH };
const git = (parameters: string[]): void => {
  execFileSync('git', parameters, { cwd: root, env: environment });
};

beforeAll(() => {
  mkdirSync(nodePath.join(root, 'hooks'), { recursive: true });
  for (const file of ['checks.mjs', 'handle-event.mjs']) {
    copyFileSync(nodePath.join(import.meta.dirname, file), nodePath.join(root, 'hooks', file));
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
  for (const directory of worktrees) {
    git(['worktree', 'add', '--quiet', '--detach', directory]);
  }
  for (const directory of [root, ...worktrees]) {
    const binaries = nodePath.join(directory, 'node_modules/.bin');
    mkdirSync(nodePath.join(directory, 'src/helpers'), { recursive: true });
    mkdirSync(binaries, { recursive: true });
    writeFileSync(nodePath.join(directory, 'src/helpers/theme.ts'), 'isConfigured: false');
    writeFileSync(nodePath.join(directory, 'src/page.md'), 'test');
    const tools = Object.entries({ gitleaks: 7, secretlint: 1 });
    for (const [name, code] of tools) {
      const script = `#!/usr/bin/env node\nprocess.exit(${String(code)});\n`;
      writeFileSync(nodePath.join(binaries, name), script, { mode: 0o755 });
    }
  }
  git(['worktree', 'add', '--quiet', '--detach', withoutDependencies]);
  writeFileSync(nodePath.join(withoutDependencies, 'notes.md'), 'test');
});

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

const invoke = (event: Record<string, unknown>): unknown => {
  const input = JSON.stringify({ cwd, ...event });
  const path = `${bin}${nodePath.delimiter}${process.env.PATH ?? ''}`;
  const output = execFileSync(process.execPath, [runner], {
    cwd,
    encoding: 'utf8',
    env: { ...environment, PATH: path },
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

it.each(['Edit', 'Write'])('テーマ未設定なら %s を拒否すること', (tool) => {
  const toolInput = { file_path: nodePath.join(cwd, 'page.tsx') };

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

it.each(worktrees)('作業ツリー %s のテーマ設定に従って編集を拒否すること', (directory) => {
  const actual = invoke({
    cwd: nodePath.join(directory, 'src'),
    hook_event_name: 'PreToolUse',
    tool_input: { file_path: 'page.tsx' },
    tool_name: 'Write',
  });

  expect(actual).toMatchObject(denial);
});

it.each(worktrees)('別の作業ツリー %s にあるファイルも検査すること', (directory) => {
  const path = nodePath.join(directory, 'src/page.md');

  const actual = invoke({
    hook_event_name: 'PostToolUse',
    tool_input: { file_path: path },
    tool_name: 'Edit',
  });

  const expected = { hookSpecificOutput: { additionalContext: expect.stringContaining(path) } };
  expect(actual).toMatchObject(expected);
});

it('依存関係のない作業ツリーの編集も、セッションのルートの secretlint で検査すること', () => {
  const path = nodePath.join(withoutDependencies, 'notes.md');

  const actual = invoke({
    hook_event_name: 'PostToolUse',
    tool_input: { file_path: path },
    tool_name: 'Edit',
  });

  const expected = { hookSpecificOutput: { additionalContext: expect.stringContaining(path) } };
  expect(actual).toMatchObject(expected);
});

it('依存関係のない作業ツリーでも、プロンプトの機密情報を検査すること', () => {
  const actual = invoke({
    cwd: withoutDependencies,
    hook_event_name: 'UserPromptSubmit',
    prompt: 'private text',
  });

  expect(actual).toMatchObject({ decision: 'block' });
});

it('登録されていない外部ディレクトリは検査しないこと', () => {
  const path = nodePath.join(sandbox, 'unrelated.md');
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
  writeFileSync(nodePath.join(root, '.gitignore'), 'src/helpers/theme.ts\n');

  const actual = invoke({ hook_event_name: 'Stop', stop_hook_active: false });

  expect(actual).toBeNull();
});
