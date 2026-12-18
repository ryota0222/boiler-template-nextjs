#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execute } from './checks.mjs';
import { formatResult, normalizeEvent } from './events.mjs';

const name = process.argv[2];
if (!['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop'].includes(name)) {
  console.error('Unsupported hook event');
  process.exit(1);
}
try {
  const event = JSON.parse(readFileSync(0, 'utf8'));
  const cwd = resolve(process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd());
  const result = execute(normalizeEvent(event, name, cwd));
  const response = formatResult(result, name);
  if (response) console.log(JSON.stringify(response));
} catch (error) {
  console.error('Agent Hook failed: ' + (error instanceof Error ? error.message : String(error)));
  process.exit(2);
}
