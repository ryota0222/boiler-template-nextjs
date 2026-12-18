#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  checkEditedFiles,
  checkGitCommand,
  checkPrompt,
  checkStop,
  checkTheme,
} from './checks.mjs';

function editedFiles({ tool_name, tool_input, cwd, hook_event_name }) {
  const input = tool_input ?? {};
  if (tool_name === 'Edit' || tool_name === 'Write') {
    return input.file_path ? [resolve(cwd, input.file_path)] : [];
  }
  if (tool_name !== 'apply_patch') return [];

  // Codex のパッチは複数ファイルを含む。移動前は両方、移動後は移動先だけを検査する。
  const files = new Set();
  const before = hook_event_name === 'PreToolUse';
  let source;
  for (const line of (input.command ?? input.patch ?? '').split(/\r?\n/)) {
    const header = /^\*\*\* (Add File|Update File|Delete File|Move to): (.+)$/.exec(line);
    if (!header) continue;
    const path = resolve(cwd, header[2].trim());
    if (header[1] === 'Move to' && !before) files.delete(source);
    if (header[1] !== 'Delete File' || before) files.add(path);
    source = header[1] === 'Update File' ? path : undefined;
  }
  return [...files];
}

function check(event) {
  const cwd = resolve(import.meta.dirname, '..');
  switch (event.hook_event_name) {
    case 'UserPromptSubmit':
      return checkPrompt({ cwd, prompt: event.prompt });
    case 'PreToolUse':
      if (event.tool_name === 'Bash') {
        const command = event.tool_input?.command;
        return checkGitCommand({
          cwd,
          command: Array.isArray(command) ? command.join(' ') : command,
        });
      }
      return checkTheme({ cwd, files: editedFiles(event) });
    case 'PostToolUse':
      return checkEditedFiles({ cwd, files: editedFiles(event) });
    case 'Stop':
      return checkStop({ cwd, stopHookActive: event.stop_hook_active === true });
    default:
      throw new Error('Unsupported hook event');
  }
}

function response(hookEventName, { blocked, message }) {
  if (!blocked) return message ? { systemMessage: message } : null;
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
    return { hookSpecificOutput: { hookEventName, additionalContext: message } };
  }
  return { decision: 'block', reason: message };
}

try {
  const event = JSON.parse(readFileSync(0, 'utf8'));
  const output = response(event.hook_event_name, check(event));
  if (output) console.log(JSON.stringify(output));
} catch (error) {
  console.error('Agent Hook failed: ' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
}
