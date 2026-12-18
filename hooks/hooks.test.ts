import { describe, expect, it, vi } from 'vitest';
import {
  checkEditedFiles,
  checkGitCommand,
  checkPrompt,
  checkStop,
  checkTheme,
} from './checks.mjs';
import { extractFiles, formatResult, normalizeEvent } from './events.mjs';

const cwd = '/repo';
const ok = { status: 0, stdout: '', stderr: '' };

describe('Agent-independent hook policies', () => {
  it('rejects a prompt when secretlint finds a secret', () => {
    const run = vi.fn(() => ({ status: 1, stdout: '', stderr: 'secret detected' }));
    const result = checkPrompt({ cwd, prompt: 'key=secret' }, { run, exists: () => true });
    expect(result.blocked).toBe(true);
    expect(result.message).toContain('secret detected');
  });

  it('prevents source edits before theme setup except for the theme itself', () => {
    const deps = {
      exists: (path: string) => !path.endsWith('.template-dev'),
      read: () => 'isConfigured: false',
    };
    expect(checkTheme({ cwd, files: ['/repo/src/app/page.tsx'] }, deps).blocked).toBe(true);
    expect(checkTheme({ cwd, files: ['/repo/src/helpers/theme.ts'] }, deps).blocked).toBe(false);
  });

  it('runs eslint, prettier, vitest and secretlint after edits', () => {
    const run = vi.fn((_file: string, _args: string[]) => ok);
    expect(
      checkEditedFiles({ cwd, files: ['/repo/src/a.ts'] }, { run, exists: () => true }).blocked
    ).toBe(false);
    expect(run).toHaveBeenCalledTimes(4);
  });

  it('reports failed file checks', () => {
    const run = vi.fn(() => ({ status: 1, stdout: '', stderr: 'failed' }));
    expect(
      checkEditedFiles({ cwd, files: ['/repo/src/a.ts'] }, { run, exists: () => true }).message
    ).toContain('ESLint');
  });

  it('only scans commit and push operations via Gitleaks', () => {
    const run = vi.fn((_file: string, _args: string[]) => ({
      status: 7,
      stdout: '',
      stderr: 'redacted',
    }));
    expect(checkGitCommand({ cwd, command: 'git commit -m msg' }, { run }).blocked).toBe(true);
    run.mockClear();
    expect(checkGitCommand({ cwd, command: 'git status' }, { run }).blocked).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('skips stop verification without edited TypeScript files', () => {
    const run = vi.fn(() => ({ ...ok, stdout: ' M README.md\n' }));
    expect(checkStop({ cwd }, { run }).blocked).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('blocks stop when typecheck fails and prevents repeated blocking loops', () => {
    const run = vi.fn((file: string, args: string[]) => {
      if (file === 'git' && args[0] === 'status') return { ...ok, stdout: ' M src/a.ts\n' };
      if (file === 'git' && args[0] === 'rev-parse')
        return { ...ok, stdout: '.git/hook-test-hash\n' };
      return file === 'pnpm' ? { status: 1, stdout: '', stderr: 'failure' } : ok;
    });
    expect(checkStop({ cwd, stopHookActive: false }, { run, exists: () => false }).blocked).toBe(
      true
    );
    const retried = checkStop({ cwd, stopHookActive: true }, { run, exists: () => false });
    expect(retried.blocked).toBe(false);
    expect(retried.message).toContain('failure');
  });
});

describe('Claude Code / Codex event adapters', () => {
  it('maps Claude Edit to the common preedit policy', () => {
    const event = { tool_name: 'Edit', tool_input: { file_path: '/repo/src/a.ts' } };
    expect(normalizeEvent(event, 'PreToolUse', cwd)).toMatchObject({
      action: 'preedit',
      files: ['/repo/src/a.ts'],
    });
  });
  it('maps multiple Codex apply_patch paths and ignores paths outside project', () => {
    const event = {
      tool_name: 'apply_patch',
      tool_input: {
        command:
          '*** Update File: src/a.ts\n*** Add File: src/b.tsx\n*** Delete File: ../outside.ts',
      },
    };
    expect(extractFiles(event, cwd)).toEqual(['/repo/src/a.ts', '/repo/src/b.tsx']);
  });
  it('understands portable file.modify tool profiles', () => {
    const event = {
      tool_profile: {
        name: 'file.modify',
        input: {
          operations: [
            { kind: 'edit', path: '/repo/a.ts' },
            { kind: 'move', from: '/repo/a.ts', to: '/repo/b.ts' },
          ],
        },
      },
    };
    expect(extractFiles(event, cwd)).toEqual(['/repo/a.ts', '/repo/b.ts']);
  });
  it('returns the correct deny message for pre-tool hook', () => {
    expect(formatResult({ blocked: true, message: 'blocked' }, 'PreToolUse')).toMatchObject({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'blocked',
      },
    });
  });
  it('returns actionable feedback after a tool runs', () => {
    expect(formatResult({ blocked: true, message: 'lint errors' }, 'PostToolUse')).toMatchObject({
      decision: 'block',
      reason: 'lint errors',
    });
  });
  it('prevents stop on test failures', () => {
    expect(formatResult({ blocked: true, message: 'test failed' }, 'Stop')).toEqual({
      decision: 'block',
      reason: 'test failed',
    });
  });
});
