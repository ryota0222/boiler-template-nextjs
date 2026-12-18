#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { execute, run } from './checks.mjs';
import { formatResult, normalizeEvent } from './events.mjs';
import { nativeEvent, nativeResult } from './native.mjs';

try {
  const native = process.argv[2] === '--native';
  const input = JSON.parse(readFileSync(0, 'utf8'));
  if (!isAbsolute(input.cwd)) throw new Error('Expected absolute cwd');
  const event = native ? nativeEvent(input) : input;
  // プラグインの起動場所と検査対象のプロジェクトは異なる場合がある。
  const git = run('git', ['rev-parse', '--show-toplevel'], { cwd: event.cwd });
  const root = git.status === 0 ? git.stdout.trimEnd() : event.cwd;
  const result = execute(normalizeEvent(event, root));
  const format = native ? nativeResult : formatResult;
  const response = format(result, event.hook_event_name);
  if (response) console.log(JSON.stringify(response));
} catch (error) {
  console.error('Agent Hook failed: ' + (error instanceof Error ? error.message : String(error)));
  process.exit(1);
}
