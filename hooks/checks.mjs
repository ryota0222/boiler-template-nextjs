import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    input: options.input,
    maxBuffer: 4 * 1024 * 1024,
    timeout: options.timeout ?? 60000,
  });
  return {
    status: result.error ? -1 : (result.status ?? -1),
    stderr: result.stderr ?? result.error?.message ?? '',
    stdout: result.stdout ?? '',
  };
};

export function projectPath(cwd, name) {
  if (typeof name !== 'string' || !name) {
    return null;
  }
  const file = resolve(cwd, name);
  const rel = relative(cwd, file);
  return rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel) ? null : file;
}

const success = () => ({ blocked: false, message: '' });
/** @param {string} message */
const failure = (message) => ({ blocked: true, message });
/** @param {string} message */
const notice = (message) => ({ blocked: false, message });
const output = (result) => [result.stdout, result.stderr].filter(Boolean).join('\n').trim();

const missingSecretlint =
  'secretlint が見つからないため、機密情報の検査を省略しました。pnpm install を実行してください。';

export function checkEditedFiles({ groups, root }, deps = {}) {
  const invoke = deps.run ?? run;
  const exists = deps.exists ?? existsSync;
  const warnings = [];
  const sources = [];
  let skipped = false;

  // 長い診断やテストの実行よりも、全作業ツリーの機密情報検査を優先する。
  for (const [cwd, files] of groups) {
    const secret = findSecretlint([cwd, root ?? cwd], exists);
    for (const file of files) {
      if (!exists(file)) {
        continue;
      }
      const rel = '.' + sep + relative(cwd, file);
      if (!secret) {
        skipped = true;
      } else if (invoke(secret, [rel], { cwd, timeout: 30000 }).status !== 0) {
        warnings.push('secretlint: ' + file + ' を確認してください。');
      }
      if (/\.tsx?$/.test(rel) && !/\.config\.ts$/.test(rel)) {
        sources.push({ cwd, rel });
      }
    }
  }

  const issues = [];
  for (const { cwd, rel } of sources) {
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
      if (result.status !== 0) {
        // 機密情報がある場合、他のツールの出力にもソースの断片が含まれ得る。
        const details = warnings.length ? '' : '\n' + output(result).slice(0, 2000);
        issues.push(label + ': ' + rel + details);
      }
    }
  }
  const notices = skipped ? [missingSecretlint] : [];
  const message = [...warnings, ...notices, ...issues].join('\n\n').slice(0, 9000);
  if (warnings.length || issues.length) {
    return failure(message);
  }
  return message ? notice(message) : success();
}

export function checkGitCommand({ command, cwd }, deps = {}) {
  const invoke = deps.run ?? run;
  if (!/\bgit\s+.*\b(commit|push)\b/.test(command ?? '')) {
    return success();
  }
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
  if (result.status === 7) {
    return failure('Git操作で機密情報を検出しました。\n' + output(result));
  }
  if (result.status !== 0 && result.status !== -1) {
    return failure('Gitleaksの実行に失敗しました。\n' + output(result));
  }
  return success();
}

export function checkPrompt({ cwd, prompt, root = cwd }, deps = {}) {
  const invoke = deps.run ?? run;
  const exists = deps.exists ?? existsSync;
  if (!prompt) {
    return success();
  }
  const binary = findSecretlint([cwd, root], exists);
  if (!binary) {
    return notice(missingSecretlint);
  }
  const result = invoke(binary, ['--stdinFileName=prompt.txt'], {
    cwd,
    input: prompt,
    timeout: 15000,
  });
  return result.status === 0
    ? success()
    : failure('プロンプトの機密情報検査に失敗しました。内容を確認して再送信してください。');
}

export function checkStop({ cwd, stopHookActive = false }, deps = {}) {
  const invoke = deps.run ?? run;
  const exists = deps.exists ?? existsSync;
  const read = deps.read ?? readFileSync;
  const write = deps.write ?? writeFileSync;
  const status = invoke('git', ['status', '--porcelain', '--untracked-files=all'], { cwd });
  if (status.status !== 0 || !status.stdout.split('\n').some((line) => /\.tsx?$/.test(line))) {
    return success();
  }
  const diff = invoke('git', ['diff', 'HEAD', '--binary', '--', '*.ts', '*.tsx'], { cwd });
  const untracked = invoke(
    'git',
    ['ls-files', '--others', '--exclude-standard', '-z', '--', '*.ts', '*.tsx'],
    { cwd }
  );
  if (diff.status !== 0 || untracked.status !== 0) {
    return success();
  }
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
  if (gitPath.status !== 0) {
    return success();
  }
  const cache = resolve(cwd, gitPath.stdout.trim());
  if (exists(cache) && read(cache, 'utf8').trim() === fingerprint) {
    return success();
  }
  const errors = [];
  for (const [label, args] of [
    ['typecheck', ['typecheck']],
    ['unit tests', ['exec', 'vitest', 'run', '--project', 'unit']],
  ]) {
    const result = invoke('pnpm', args, { cwd, timeout: 240000 });
    if (result.status !== 0) {
      errors.push(label + ': ' + output(result));
    }
  }
  if (!errors.length) {
    write(cache, fingerprint);
    return success();
  }
  const message = '型検査または単体テストが失敗しました。\n' + errors.join('\n');
  return stopHookActive ? { blocked: false, message } : failure(message);
}

export function checkTheme({ cwd, files }, deps = {}) {
  const exists = deps.exists ?? existsSync;
  const read = deps.read ?? readFileSync;
  if (exists(resolve(cwd, '.agents/.template-dev'))) {
    return success();
  }
  const theme = resolve(cwd, 'src/helpers/theme.ts');
  if (!exists(theme) || !/isConfigured:\s*false/.test(read(theme, 'utf8'))) {
    return success();
  }
  for (const entry of files ?? []) {
    const file = projectPath(cwd, entry);
    if (!file) {
      continue;
    }
    const rel = relative(cwd, file).replaceAll('\\', '/');
    if (rel.startsWith('src/') && rel !== 'src/helpers/theme.ts') {
      return failure('編集前に setup-theme スキルでテーマを設定してください。');
    }
  }
  return success();
}

// pnpm install をしていない作業ツリーでは、セッションのルートの secretlint を使う。
function findSecretlint(directories, exists) {
  for (const directory of directories) {
    const binary = resolve(directory, 'node_modules/.bin/secretlint');
    if (exists(binary)) {
      return binary;
    }
  }
  return null;
}
