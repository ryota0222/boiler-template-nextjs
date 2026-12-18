# Agent hooks

The shell scripts in this directory are shared by Claude Code and Codex. Do not duplicate these scripts under `.claude/` or `.codex/`.

- Claude Code loads event registrations from `.claude/settings.json` and runs these scripts directly.
- Codex loads `.codex/hooks.json` from a **trusted** project. Review and enable these hooks with `/hooks` before using them.
- `codex-adapter.mjs` maps the file paths in Codex's `apply_patch` events to the existing Claude-compatible `tool_input.file_path` payload. It runs the theme guard before edits, and lint / related unit tests / secretlint after edits.
- Both agents run prompt secret scanning, Gitleaks checks on git commit/push, and the Stop typecheck/unit-test verification.
- The adapter requires Node.js; the shell scripts require Bash and the utilities used in the project's existing toolchain.

Codex may run local tools other than `apply_patch`; the file-level checks currently only apply to `apply_patch`. CI and Lefthook remain the authoritative checks. Hooks are defense-in-depth, not a security boundary.

To check the hooks manually, run `bash hooks/verify-on-stop.sh` with `CLAUDE_PROJECT_DIR` set to the repository root and a valid hook event on standard input. Avoid disabling Git hooks or CI checks.
