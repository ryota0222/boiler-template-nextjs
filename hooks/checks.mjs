import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

export const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    input: options.input,
    encoding: 'utf8',
    timeout: options.timeout ?? 60000,
    maxBuffer: 4 * 1024 * 1024,
  });
  return {
    status: result.error ? -1 : (result.status ?? -1),
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? result.error?.message ?? '',
  };
};

export function projectPath(cwd, name) {
  if (typeof name !== 'string' || !name) return null;
  const file = resolve(cwd, name),
    rel = relative(cwd, file);
  return rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel) ? null : file;
}

const success = () => ({ blocked: false, message: '' });
const failure = (message) => ({ blocked: true, message });
const output = (result) => [result.stdout, result.stderr].filter(Boolean).join('\n').trim();

export function checkPrompt({ cwd, prompt }, deps = {}) {
  const invoke = deps.run ?? run,
    exists = deps.exists ?? existsSync;
  if (!prompt) return success();
  const binary = resolve(cwd, 'node_modules/.bin/secretlint');
  if (!exists(binary)) return success();
  const result = invoke(binary, ['--stdinFileName=prompt.txt'], {
    cwd,
    input: prompt,
    timeout: 15000,
  });
  return result.status === 0
    ? success()
    : failure('プロンプトの機密情報検査に失敗しました。内容を確認して再送信してください。');
}

export function checkTheme({ cwd, files }, deps = {}) {
  const exists = deps.exists ?? existsSync,
    read = deps.read ?? readFileSync;
  if (exists(resolve(cwd, '.claude/.template-dev'))) return success();
  const theme = resolve(cwd, 'src/helpers/theme.ts');
  if (!exists(theme) || !/isConfigured:\s*false/.test(read(theme, 'utf8'))) return success();
  for (const entry of files ?? []) {
    const file = projectPath(cwd, entry);
    if (!file) continue;
    const rel = relative(cwd, file).replaceAll('\\', '/');
    if (rel.startsWith('src/') && rel !== 'src/helpers/theme.ts')
      return failure('テーマ未設定です。編集前に /setup-theme を実行してください。');
  }
  return success();
}

export function checkGitCommand({ cwd, command }, deps = {}) {
  const invoke = deps.run ?? run;
  if (!/\bgit\s+.*\b(commit|push)\b/.test(command ?? '')) return success();
  const commit = /\bgit\s+.*\bcommit\b/.test(command);
  const args = [
    'git',
    ...(commit ? ['--pre-commit', '--staged'] : []),
    '--redact',
    '--no-banner',
    '--exit-code',
    '7',
  ];
  const result = invoke('gitleaks', args, { cwd, timeout: 60000 });
  if (result.status === 7) return failure('Git操作で機密情報を検出しました。\n' + output(result));
  if (result.status !== 0 && result.status !== -1)
    return failure('Gitleaksの実行に失敗しました。\n' + output(result));
  return success();
}

export function checkEditedFiles({ cwd, files }, deps = {}) {
  const invoke = deps.run ?? run,
    exists = deps.exists ?? existsSync;
  const issues = [];
  for (const entry of new Set(files ?? [])) {
    const file = projectPath(cwd, entry);
    if (!file || !exists(file)) continue;
    const rel = '.' + sep + relative(cwd, file);
    if (/\.tsx?$/.test(rel) && !/\.config\.ts$/.test(rel)) {
      const commands = [
        ['ESLint', ['exec', 'eslint', rel]],
        ['Prettier', ['exec', 'prettier', '--check', rel]],
        [
          'Vitest',
          ['exec', 'vitest', 'related', rel, '--run', '--project', 'unit', '--passWithNoTests'],
        ],
      ];
      for (const [label, args] of commands) {
        const result = invoke('pnpm', args, { cwd, timeout: 120000 });
        if (result.status !== 0) issues.push(label + ': ' + rel + '\n' + output(result));
      }
    }
    const secret = resolve(cwd, 'node_modules/.bin/secretlint');
    if (exists(secret)) {
      const result = invoke(secret, [rel], { cwd, timeout: 30000 });
      if (result.status !== 0) issues.push('secretlint: ' + rel + ' を確認してください。');
    }
  }
  return issues.length ? failure(issues.join('\n\n').slice(0, 12000)) : success();
}

export function checkStop({ cwd, stopHookActive = false }, deps = {}) {
  const invoke = deps.run ?? run,
    exists = deps.exists ?? existsSync;
  const read = deps.read ?? readFileSync,
    write = deps.write ?? writeFileSync;
  const status = invoke('git', ['status', '--porcelain', '--untracked-files=all'], { cwd });
  if (status.status !== 0 || !status.stdout.split('\n').some((line) => /\.tsx?$/.test(line)))
    return success();
  const diff = invoke('git', ['diff', 'HEAD', '--binary', '--', '*.ts', '*.tsx'], { cwd });
  const untracked = invoke(
    'git',
    ['ls-files', '--others', '--exclude-standard', '-z', '--', '*.ts', '*.tsx'],
    { cwd }
  );
  if (diff.status !== 0 || untracked.status !== 0) return success();
  const hash = createHash('sha256');
  hash.update(diff.stdout);
  for (const name of untracked.stdout.split('\0').filter(Boolean)) {
    const path = projectPath(cwd, name);
    if (path && exists(path)) {
      hash.update(name);
      hash.update(read(path));
    }
  }
  const fingerprint = hash.digest('hex');
  const gitPath = invoke('git', ['rev-parse', '--git-path', 'agent-verify-on-stop.hash'], { cwd });
  if (gitPath.status !== 0) return success();
  const cache = resolve(cwd, gitPath.stdout.trim());
  if (exists(cache) && read(cache, 'utf8').trim() === fingerprint) return success();
  const errors = [];
  for (const [label, args] of [
    ['typecheck', ['typecheck']],
    ['unit tests', ['exec', 'vitest', 'run', '--project', 'unit']],
  ]) {
    const result = invoke('pnpm', args, { cwd, timeout: 240000 });
    if (result.status !== 0) errors.push(label + ': ' + output(result));
  }
  if (!errors.length) {
    write(cache, fingerprint);
    return success();
  }
  const message = '型検査または単体テストが失敗しました。\n' + errors.join('\n');
  return stopHookActive ? { blocked: false, message } : failure(message);
}

export function execute(request, deps = {}) {
  switch (request.action) {
    case 'prompt':
      return checkPrompt(request, deps);
    case 'preedit':
      return checkTheme(request, deps);
    case 'precommand':
      return checkGitCommand(request, deps);
    case 'postedit':
      return checkEditedFiles(request, deps);
    case 'stop':
      return checkStop(request, deps);
    default:
      return success();
  }
}
