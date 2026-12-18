import { projectPath } from './checks.mjs';

function modifiedFiles(profile, cwd, before) {
  if (profile?.name !== 'file.modify' || profile.result?.error !== undefined) return [];
  const paths = new Set();
  const removed = new Set();
  for (const operation of profile.input.operations) {
    switch (operation.kind) {
      case 'edit':
      case 'write':
        paths.add(operation.path);
        break;
      case 'delete':
        if (before) paths.add(operation.path);
        else removed.add(operation.path);
        break;
      case 'move':
        if (before) paths.add(operation.from);
        else removed.add(operation.from);
        paths.add(operation.to);
        break;
    }
  }
  for (const path of removed) paths.delete(path);
  return [...paths].map((path) => projectPath(cwd, path)).filter(Boolean);
}

export function normalizeEvent(event, cwd) {
  const profile = event.tool_profile;
  switch (event.hook_event_name) {
    case 'UserPromptSubmit':
      return { action: 'prompt', cwd, prompt: event.prompt };
    case 'Stop':
      return { action: 'stop', cwd, stopHookActive: event.continuation_active === true };
    case 'PreToolUse':
    case 'PostToolUse': {
      const before = event.hook_event_name === 'PreToolUse';
      if (before && profile?.name === 'shell') {
        return { action: 'precommand', cwd, command: profile.input.command };
      }
      const files = modifiedFiles(profile, cwd, before);
      if (files.length) return { action: before ? 'preedit' : 'postedit', cwd, files };
      return { action: 'noop' };
    }
    default:
      throw new Error('Unsupported hook event');
  }
}

export function formatResult({ blocked, message }, name) {
  if (!blocked) return null;
  if (name === 'PostToolUse') return { additional_context: message };
  return { decision: name === 'Stop' ? 'continue' : 'deny', reason: message };
}
