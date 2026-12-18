#!/usr/bin/env node
// Adapt Codex apply_patch events to the shared Claude-compatible file hooks.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

const mode = process.argv[2];
if (!['preedit', 'postedit'].includes(mode)) process.exit(1);

let input;
try {
  input = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  console.error('Could not parse hook event JSON');
  process.exit(2);
}

const cwd = resolve(input.cwd || process.cwd());
const patch = input.tool_input?.command ?? input.tool_input?.patch ?? '';
const candidates = [];
if (typeof input.tool_input?.file_path === 'string') candidates.push(input.tool_input.file_path);
if (typeof patch === 'string') {
  for (const match of patch.matchAll(/^\*\*\* (?:Update|Add|Delete|Move to) File: (.+)$/gm)) {
    candidates.push(match[1].trim());
  }
}

const files = [...new Set(candidates.map(file => isAbsolute(file) ? resolve(file) : resolve(cwd, file)))].filter(file => {
  const rel = relative(cwd, file);
  return rel !== '..' && !rel.startsWith('../') && !isAbsolute(rel);
});
if (files.length === 0) process.exit(0);

const env = { ...process.env, CLAUDE_PROJECT_DIR: cwd };
const errors = [];
for (const file of files) {
  const scripts = mode === 'preedit'
    ? ['require-theme-setup.sh']
    : ['lint-and-test.sh', 'secretlint-postedit.sh'];
  if (mode === 'postedit' && !existsSync(file)) continue;
  for (const script of scripts) {
    const result = spawnSync('bash', [resolve(cwd, 'hooks', script)], {
      cwd,
      env,
      input: JSON.stringify({
        ...input,
        tool_input: { ...input.tool_input, file_path: file },
      }),
      encoding: 'utf8',
      timeout: script === 'lint-and-test.sh' ? 120000 : 30000,
    });
    if (result.error || result.status !== 0) {
      errors.push([script, file, result.stderr || result.error?.message || 'Hook failed'].join(': '));
    } else if (result.stdout?.trim()) {
      try {
        const parsed = JSON.parse(result.stdout);
        const detail = parsed.hookSpecificOutput?.additionalContext ?? parsed.systemMessage;
        if (detail) errors.push([script, file, detail].join(': '));
      } catch {
        errors.push([script, file, result.stdout].join(': '));
      }
    }
  }
}
if (errors.length === 0) process.exit(0);
const message = errors.join('\n').slice(0, 12000);
if (mode === 'preedit') {
  console.error(message);
  process.exit(2);
}
console.log(JSON.stringify({
  decision: 'block',
  reason: message,
  hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: message },
}));
