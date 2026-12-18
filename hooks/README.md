# Agent Hooks

このディレクトリが [Agent Plugins 1.1](https://agent-plugins.org/specification) のプラグインルートです。
対応クライアントには `hooks/` 単体を登録します。アプリ本体や環境変数ファイルを含める必要はありません。
Node.js 24、Git、pnpm、プロジェクトの開発依存関係と Gitleaks を使います。

## 読み込み方法

- **Agent Plugins 1.1 対応クライアント**では、`plugin.json` と同じ階層の `hooks.json` から `run.mjs` を起動します。検査対象はイベントの `cwd` が属する Git リポジトリです。Git 管理外では `cwd` を使います。
- **Claude Code と Codex** では、テンプレート同梱の `.claude/settings.json` と `.codex/hooks.json` が `run.mjs --native` を呼びます。`/hooks` で内容を確認し、信頼できるプロジェクトでのみ有効にしてください。
- 同一クライアントで両方を有効にすると検査が重複します。プロジェクト設定を使う場合はプラグインの追加登録は不要です。

## 検査内容

- `UserPromptSubmit` で secretlint にプロンプトを渡し、検出時は送信を拒否します。
- `PreToolUse` で `shell` の Git commit / push を Gitleaks で検査し、`file.modify` の編集前にテーマ設定を確認します。
- `PostToolUse` で編集後のファイルを secretlint で検査します。対象の TypeScript ファイルでは ESLint、Prettier、関連する単体テストも実行し、問題を追加コンテキストとして返します。
- `Stop` で未コミットの TypeScript 変更に対して型検査と単体テストを実行します。失敗時は継続を求め、継続中の再要求は抑止します。

`events.mjs` が標準イベントと応答を扱い、`checks.mjs` が検査を実行します。
`native.mjs` は Claude Code の `Edit` / `Write`、Codex の `apply_patch`、両者の `Bash` と応答形式を変換します。

標準のツール検査はクライアントが通知するプロファイルに依存します。
シェル経由のファイル変更などは追跡できません。Lefthook と CI でも引き続き検査します。

## テスト

```bash
pnpm exec vitest run --project unit hooks/
```

検査ロジック、イベント変換、プラグイン設定から起動した Node.js プロセスの標準入出力を検証します。
