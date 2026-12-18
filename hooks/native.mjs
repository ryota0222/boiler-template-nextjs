import { resolve } from 'node:path';

function patchOperations(patch, cwd) {
  const operations = [];
  let source;
  for (const line of patch.split(/\r?\n/)) {
    const header = /^\*\*\* (Update|Add|Delete) File: (.+)$/.exec(line);
    const move = /^\*\*\* Move to: (.+)$/.exec(line);
    if (header) {
      const kind = { Update: 'edit', Add: 'write', Delete: 'delete' }[header[1]];
      const path = resolve(cwd, header[2].trim());
      operations.push({ kind, path });
      source = kind === 'edit' ? path : undefined;
    } else if (move && source) {
      operations.push({ kind: 'move', from: source, to: resolve(cwd, move[1].trim()) });
      source = undefined;
    }
  }
  return operations;
}

// Claude Code と Codex のプロジェクト設定から呼ばれたときだけツール名を解釈する。
export function nativeEvent(event) {
  const input = event.tool_input ?? {};
  let profile;
  if (event.tool_name === 'Bash') {
    const command = Array.isArray(input.command) ? input.command.join(' ') : input.command;
    profile = { name: 'shell', input: { command } };
  } else {
    let operations = [];
    if (event.tool_name === 'apply_patch') {
      operations = patchOperations(input.command ?? input.patch ?? '', event.cwd);
    } else if (['Edit', 'Write'].includes(event.tool_name) && input.file_path) {
      const kind = event.tool_name === 'Edit' ? 'edit' : 'write';
      operations.push({ kind, path: resolve(event.cwd, input.file_path) });
    }
    if (operations.length) profile = { name: 'file.modify', input: { operations } };
  }
  return { ...event, tool_profile: profile, continuation_active: event.stop_hook_active };
}

export function nativeResult({ blocked, message }, name) {
  if (!blocked) return message ? { systemMessage: message } : null;
  if (name === 'PreToolUse') {
    return {
      hookSpecificOutput: {
        hookEventName: name,
        permissionDecision: 'deny',
        permissionDecisionReason: message,
      },
    };
  }
  if (name === 'PostToolUse') {
    return { hookSpecificOutput: { hookEventName: name, additionalContext: message } };
  }
  return { decision: 'block', reason: message };
}
