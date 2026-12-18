import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import config from './hooks.json';
import plugin from './plugin.json';

it('loads the four handlers from the Agent Plugins 1.1 package', () => {
  const schema = 'https://agent-plugins.org/schemas/1.1.0/';
  expect(plugin.$schema).toBe(schema + 'plugin.schema.json');
  expect(config.$schema).toBe(schema + 'hooks.schema.json');
  expect(Object.keys(config.hooks).sort()).toEqual([
    'PostToolUse',
    'PreToolUse',
    'Stop',
    'UserPromptSubmit',
  ]);
  for (const handlers of Object.values(config.hooks)) {
    expect(handlers).toEqual([{ command: 'node', args: ['${PLUGIN_ROOT}/run.mjs'] }]);
  }
});

it('reads stdin in the plugin directory but checks the agent workspace', () => {
  const root = import.meta.dirname;
  const cwd = mkdtempSync(join(tmpdir(), 'hook test '));
  try {
    const theme = join(cwd, 'src/helpers/theme.ts');
    mkdirSync(join(cwd, 'src/helpers'), { recursive: true });
    writeFileSync(theme, 'isConfigured: false');
    const handler = config.hooks.PreToolUse[0]!;
    const args = handler.args.map((arg) => arg.replace('${PLUGIN_ROOT}', root));
    const invoke = (path: string) => {
      const input = JSON.stringify({
        hook_event_name: 'PreToolUse',
        session_id: 'test',
        cwd,
        tool_use_id: 'edit',
        tool_name: 'CustomEditor',
        tool_input: null,
        tool_profile: { name: 'file.modify', input: { operations: [{ kind: 'write', path }] } },
      });
      return execFileSync(handler.command, args, { input, cwd: root, encoding: 'utf8' });
    };
    expect(JSON.parse(invoke(join(cwd, 'src/page.tsx')))).toEqual({
      decision: 'deny',
      reason: expect.any(String),
    });
    expect(invoke(theme)).toBe('');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
