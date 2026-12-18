---
description: Why the files that enforce lint, verification, secret-scanning, and supply-chain gates are protected, and what to do instead of editing them
paths:
  [
    'eslint.config.ts',
    'eslint-rules/**',
    '.claude/settings.json',
    '.codex/hooks.json',
    'hooks/**',
    '.npmrc',
    'pnpm-workspace.yaml',
    'lefthook.yml',
    '.secretlintrc.json',
    '.github/workflows/**',
    'REVIEW.md',
  ]
---

# Protected Files

These files enforce the repository's lint, verification, secret-scanning, and supply-chain gates. Editing them to make a lint error, a failing hook, a scan error, or a blocked install go away silently removes the protection the gate exists to provide.

`.claude/settings.json` asks the user before Claude's file tools edit them (`permissions.ask`). That rule does not cover a script run through Bash, so do not edit them that way either. When a change is genuinely needed, describe the change and the reason, and ask the user.

## eslint.config.ts and eslint-rules/

Fix the code instead of loosening a rule. When a rule must be suppressed in one place, use a disable comment with a Japanese reason (`coding-standards.md`, "ESLint Disable Comments") rather than changing the config.

## .claude/settings.json, .codex/hooks.json and hooks/

Do not disable a hook, widen a permission, or skip a check to get past a failure.

## lefthook.yml and .github/workflows/

Do not remove a check or skip it. `.claude/settings.json` denies `git commit --no-verify` and `LEFTHOOK=0` for the same reason.

## .secretlintrc.json

For a false positive, add a `.secretlintignore` entry instead of loosening this ruleset.

## REVIEW.md

It tells `/code-review` what not to report. Do not add an exclusion or lower the Nit cap to make a finding go away.

## .npmrc and pnpm-workspace.yaml

`.npmrc` routes installs through Takumi Guard (`AGENTS.md`, "Supply Chain Protection"). Do not change the registry, and never add an auth token to it. pnpm also reads install settings from `pnpm-workspace.yaml`, such as which packages may run build scripts; do not add one to get a blocked install through.
