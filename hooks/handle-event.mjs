#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  checkEditedFiles,
  checkGitCommand,
  checkPrompt,
  checkStop,
  checkTheme,
  projectPath,
} from './checks.mjs';

function check(event) {
  const root = resolve(import.meta.dirname, '..');
  const roots = worktreeRoots(root);
  const rootFor = (path) => roots.find((dir) => projectPath(dir, path));
  const cwd = rootFor(event.cwd) ?? root;
  const files = editedFiles({ ...event, cwd: event.cwd ?? cwd });
  const groups = Map.groupBy(files, rootFor);
  groups.delete(undefined);
  switch (event.hook_event_name) {
    case 'PostToolUse':
      return checkEditedFiles({ groups, root });
    case 'PreToolUse':
      if (event.tool_name === 'Bash') {
        const command = event.tool_input?.command;
        return checkGitCommand({
          command: Array.isArray(command) ? command.join(' ') : command,
          cwd,
        });
      }
      for (const [dir, paths] of groups) {
        const result = checkTheme({ cwd: dir, files: paths });
        if (result.blocked) {
          return result;
        }
      }
      return { blocked: false, message: '' };
    case 'Stop':
      return checkStop({ cwd, stopHookActive: event.stop_hook_active === true });
    case 'UserPromptSubmit':
      return checkPrompt({ cwd, prompt: event.prompt, root });
    default:
      throw new Error('未対応のフックイベントです。');
  }
}

function editedFiles({ cwd, hook_event_name, tool_input, tool_name }) {
  const input = tool_input ?? {};
  if (tool_name === 'Edit' || tool_name === 'Write') {
    return input.file_path ? [resolve(cwd, input.file_path)] : [];
  }
  if (tool_name !== 'apply_patch') {
    return [];
  }

  // Codex のパッチは複数ファイルを含む。移動前は両方、移動後は移動先だけを検査する。
  const files = new Set();
  const before = hook_event_name === 'PreToolUse';
  let source;
  for (const line of (input.command ?? input.patch ?? '').split(/\r?\n/)) {
    const header = /^\*\*\* (Add File|Update File|Delete File|Move to): (.+)$/.exec(line);
    if (!header) {
      continue;
    }
    const path = resolve(cwd, header[2].trim());
    if (header[1] === 'Move to' && !before) {
      files.delete(source);
    }
    if (header[1] !== 'Delete File' || before) {
      files.add(path);
    }
    source = header[1] === 'Update File' ? path : undefined;
  }
  return [...files];
}

function response(hookEventName, { blocked, message }) {
  if (!blocked) {
    return message ? { systemMessage: message } : null;
  }
  if (hookEventName === 'PreToolUse') {
    return {
      hookSpecificOutput: {
        hookEventName,
        permissionDecision: 'deny',
        permissionDecisionReason: message,
      },
    };
  }
  if (hookEventName === 'PostToolUse') {
    return { hookSpecificOutput: { additionalContext: message, hookEventName } };
  }
  return { decision: 'block', reason: message };
}

// セッション開始時のルートに属する作業ツリーだけを対象にする。入れ子では深い方を選ぶ。
function worktreeRoots(root) {
  const result = spawnSync('git', ['worktree', 'list', '--porcelain', '-z'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 3000,
  });
  if (result.status !== 0) {
    return [root];
  }
  return result.stdout
    .split('\0\0')
    .map((entry) => entry.split('\0'))
    .filter(([line, ...flags]) => {
      return line.startsWith('worktree ') && !flags.some((flag) => /^(bare|prunable)\b/.test(flag));
    })
    .map(([line]) => line.slice('worktree '.length))
    .sort((left, right) => right.length - left.length);
}

try {
  const event = JSON.parse(readFileSync(0, 'utf8'));
  const output = response(event.hook_event_name, check(event));
  if (output) {
    console.log(JSON.stringify(output));
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error('フックの実行に失敗しました。' + message);
  process.exit(1);
}
