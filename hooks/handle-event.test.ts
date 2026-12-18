import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';

const root = mkdtempSync(join(realpathSync(tmpdir()), 'hook test '));
const cwd = join(root, 'src');
const bin = join(root, 'node_modules/.bin');
const runner = join(root, 'hooks/handle-event.mjs');

beforeAll(() => {
  execFileSync('git', ['init', '--quiet'], { cwd: root });
  mkdirSync(join(root, 'hooks'));
  mkdirSync(join(cwd, 'helpers'), { recursive: true });
  mkdirSync(bin, { recursive: true });
  for (const file of ['checks.mjs', 'handle-event.mjs']) {
    copyFileSync(join(import.meta.dirname, file), join(root, 'hooks', file));
  }
  writeFileSync(join(cwd, 'helpers/theme.ts'), 'isConfigured: false');
  writeFileSync(join(cwd, 'page.md'), 'test');
  for (const [name, code] of Object.entries({ secretlint: 1, gitleaks: 7 })) {
    const script = `#!/usr/bin/env node\nprocess.exit(${code});\n`;
    writeFileSync(join(bin, name), script, { mode: 0o755 });
  }
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

function invoke(name: string, fields: Record<string, unknown>) {
  const input = JSON.stringify({ cwd, hook_event_name: name, ...fields });
  const output = execFileSync(process.execPath, [runner], {
    cwd,
    input,
    encoding: 'utf8',
    env: { ...process.env, PATH: bin + delimiter + process.env.PATH },
  });
  return output ? JSON.parse(output) : null;
}

it('blocks a rejected prompt without echoing it', () => {
  const result = invoke('UserPromptSubmit', { prompt: 'private text' });
  expect(result.decision).toBe('block');
  expect(result.reason).not.toContain('private text');
});

it.each(['Edit', 'Write'])('checks Claude Code %s paths against the project root', (tool) => {
  const edit = (path: string) =>
    invoke('PreToolUse', { tool_name: tool, tool_input: { file_path: join(cwd, path) } });
  expect(edit('helpers/theme.ts')).toBeNull();
  expect(edit('page.tsx').hookSpecificOutput).toMatchObject({
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
  });
});

it('resolves multi-file Codex patches and renames from the working directory', () => {
  const command = '*** Add File: ../docs.md\n*** Update File: ../old.md\n*** Move to: page.md';
  const patch = { tool_name: 'apply_patch', tool_input: { command } };
  expect(invoke('PreToolUse', patch).hookSpecificOutput.permissionDecision).toBe('deny');
  expect(invoke('PostToolUse', patch).hookSpecificOutput).toEqual({
    hookEventName: 'PostToolUse',
    additionalContext: expect.stringContaining('page.md'),
  });
});

it('checks Git commands from both clients', () => {
  const bash = (command: string) =>
    invoke('PreToolUse', { tool_name: 'Bash', tool_input: { command } });
  expect(bash('git status')).toBeNull();
  expect(bash('git push').hookSpecificOutput.permissionDecision).toBe('deny');
});

it('returns no output on Stop with no TypeScript changes', () => {
  writeFileSync(join(root, '.gitignore'), 'src/helpers/theme.ts\n');
  expect(invoke('Stop', { stop_hook_active: false })).toBeNull();
});
