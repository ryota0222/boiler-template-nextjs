import { isAbsolute, relative, resolve } from 'node:path';

export function extractFiles(event, cwd) {
  const input = event.tool_input ?? {},
    candidates = [];
  if (typeof input.file_path === 'string') candidates.push(input.file_path);
  const profile = event.tool_profile;
  if (profile?.name === 'file.modify' && Array.isArray(profile.input?.operations)) {
    for (const operation of profile.input.operations) {
      if (['edit', 'write', 'delete'].includes(operation.kind)) candidates.push(operation.path);
      if (operation.kind === 'move') candidates.push(operation.to);
    }
  }
  const patch = input.command ?? input.patch ?? '';
  if (typeof patch === 'string' && event.tool_name === 'apply_patch') {
    for (const match of patch.matchAll(/^\*\*\* (?:Update|Add|Delete|Move to) File: (.+)$/gm))
      candidates.push(match[1].trim());
  }
  return [
    ...new Set(
      candidates
        .map((name) => (typeof name === 'string' ? resolve(cwd, name) : null))
        .filter((file) => {
          if (!file) return false;
          const rel = relative(cwd, file);
          return rel !== '..' && !rel.startsWith('../') && !isAbsolute(rel);
        })
    ),
  ];
}

export function normalizeEvent(event, name, cwd) {
  const input = event.tool_input ?? {};
  const files = extractFiles(event, cwd);
  const command =
    typeof input.command === 'string'
      ? input.command
      : Array.isArray(input.command)
        ? input.command.join(' ')
        : '';
  const action =
    name === 'UserPromptSubmit'
      ? 'prompt'
      : name === 'Stop'
        ? 'stop'
        : name === 'PreToolUse'
          ? event.tool_name === 'Bash'
            ? 'precommand'
            : files.length
              ? 'preedit'
              : 'noop'
          : name === 'PostToolUse' && files.length
            ? 'postedit'
            : 'noop';
  return {
    action,
    cwd,
    files,
    command,
    prompt: event.prompt ?? '',
    stopHookActive: event.stop_hook_active === true,
  };
}

export function formatResult(result, name) {
  if (!result.blocked && !result.message) return null;
  if (name === 'PreToolUse' && result.blocked) {
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: result.message,
      },
    };
  }
  if (name === 'PostToolUse')
    return {
      ...(result.blocked ? { decision: 'block', reason: result.message } : {}),
      hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: result.message },
    };
  if (name === 'Stop' && !result.blocked) return { systemMessage: result.message };
  if (result.blocked) return { decision: 'block', reason: result.message };
  return null;
}
