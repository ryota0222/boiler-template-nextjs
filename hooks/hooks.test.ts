import { describe, expect, it, vi } from 'vitest';
import {
  checkEditedFiles,
  checkGitCommand,
  checkPrompt,
  checkStop,
  checkTheme,
} from './checks.mjs';
import { formatResult, normalizeEvent } from './events.mjs';
import { nativeEvent, nativeResult } from './native.mjs';

const cwd = '/repo';
const ok = { status: 0, stdout: '', stderr: '' };

describe('Agent-independent hook policies', () => {
  it('rejects a prompt when secretlint finds a secret', () => {
    const run = vi.fn(() => ({ status: 1, stdout: '', stderr: 'secret detected' }));
    const result = checkPrompt({ cwd, prompt: 'key=secret' }, { run, exists: () => true });
    expect(result.blocked).toBe(true);
    expect(result.message).not.toContain('secret detected');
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

describe('Agent Plugins 1.1', () => {
  const blocked = { blocked: true, message: 'failed' };

  it('uses the shell profile independently of native tool names', () => {
    const event = {
      hook_event_name: 'PreToolUse',
      tool_name: 'RunCommand',
      tool_profile: { name: 'shell', input: { command: 'git push' } },
    };
    expect(normalizeEvent(event, cwd)).toEqual({ action: 'precommand', cwd, command: 'git push' });
  });

  it('ignores unknown profiles and opaque tool input', () => {
    const event = {
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'git push' },
      tool_profile: { name: 'other', input: { command: 'git push' } },
    };
    expect(normalizeEvent(event, cwd).action).toBe('noop');
  });

  it('checks both ends of moves before an edit and only surviving paths afterwards', () => {
    const input = {
      operations: [
        { kind: 'edit', path: '/repo/a.ts' },
        { kind: 'move', from: '/repo/a.ts', to: '/repo/b.ts' },
        { kind: 'write', path: '/repo/c.ts' },
        { kind: 'delete', path: '/repo/d.ts' },
        { kind: 'write', path: '/outside.ts' },
      ],
    };
    const profile = { name: 'file.modify', input };
    const pre = { hook_event_name: 'PreToolUse', tool_profile: profile };
    expect(normalizeEvent(pre, cwd).files).toEqual([
      '/repo/a.ts',
      '/repo/b.ts',
      '/repo/c.ts',
      '/repo/d.ts',
    ]);
    const post = { hook_event_name: 'PostToolUse', tool_profile: { ...profile, result: {} } };
    expect(normalizeEvent(post, cwd).files).toEqual(['/repo/b.ts', '/repo/c.ts']);
    post.tool_profile.result = { error: 'edit failed' };
    expect(normalizeEvent(post, cwd).action).toBe('noop');
  });

  it('uses only the response fields defined for each event', () => {
    const denial = { decision: 'deny', reason: 'failed' };
    expect(formatResult(blocked, 'UserPromptSubmit')).toEqual(denial);
    expect(formatResult(blocked, 'PreToolUse')).toEqual(denial);
    expect(formatResult(blocked, 'PostToolUse')).toEqual({ additional_context: 'failed' });
    expect(formatResult(blocked, 'Stop')).toEqual({ decision: 'continue', reason: 'failed' });
    const retry = normalizeEvent({ hook_event_name: 'Stop', continuation_active: true }, cwd);
    expect(retry.stopHookActive).toBe(true);
    expect(formatResult({ ...blocked, blocked: false }, 'Stop')).toBeNull();
  });
});

describe('Claude Code / Codex project hooks', () => {
  it('maps Claude Edit to the common preedit policy', () => {
    const event = nativeEvent({
      cwd,
      hook_event_name: 'PreToolUse',
      tool_name: 'Edit',
      tool_input: { file_path: '/repo/src/a.ts' },
    });
    expect(normalizeEvent(event, cwd)).toMatchObject({
      action: 'preedit',
      files: ['/repo/src/a.ts'],
    });
  });

  it('resolves Codex patch paths against the agent cwd and handles renames', () => {
    const event = nativeEvent({
      cwd: '/repo/src',
      hook_event_name: 'PreToolUse',
      tool_name: 'apply_patch',
      tool_input: {
        command: '*** Update File: a.ts\n*** Move to: b.tsx\n*** Delete File: ../../outside.ts',
      },
    });
    expect(normalizeEvent(event, cwd).files).toEqual(['/repo/src/a.ts', '/repo/src/b.tsx']);
  });

  it('uses native permission decisions, feedback and stop semantics', () => {
    const blocked = { blocked: true, message: 'failed' };
    expect(nativeResult(blocked, 'PreToolUse')).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'failed',
      },
    });
    expect(nativeResult(blocked, 'PostToolUse')).toEqual({
      hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: 'failed' },
    });
    expect(nativeResult(blocked, 'Stop')).toEqual({ decision: 'block', reason: 'failed' });
    expect(nativeResult(blocked, 'UserPromptSubmit')).toEqual({
      decision: 'block',
      reason: 'failed',
    });
  });
});
