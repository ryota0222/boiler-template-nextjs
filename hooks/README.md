# Agent Hooks

Claude Code と Codex で同じ検査を実行します。Node.js 24 と Git を用意し、プロジェクトのルートで `mise install` と `pnpm install` を実行してください。

## 使い方

Claude Code は `.claude/settings.json`、Codex は `.codex/hooks.json` から `node` で `hooks/handle-event.mjs` を起動します。各クライアントの `/hooks` で内容を確認し、信頼できるプロジェクトで有効にしてください。

- `UserPromptSubmit` で secretlint を実行し、機密情報を含むプロンプトの送信を止めます。
- `PreToolUse` でテーマ設定を確認し、未設定の場合は `src/helpers/theme.ts` 以外の `src/` の編集を止めます。Git のコミットとプッシュの前には Gitleaks を実行します。
- `PostToolUse` で編集したファイルを secretlint で検査します。TypeScript ファイルには ESLint、Prettier、関連する単体テストも実行し、問題をエージェントに伝えます。
- `Stop` で未コミットの TypeScript 変更があれば型検査と単体テストを実行します。失敗時は一度だけ修正を求めます。

編集の検査対象は Claude Code の `Edit` と `Write`、Codex の `apply_patch` です。シェル経由の書き込みなどは対象外です。Lefthook と CI でも引き続き検査します。

Git worktree での編集は、ファイルが属する作業ツリーのルートを基準に検査します。各作業ツリーで `pnpm install` を実行してください。未実行の作業ツリーでは、セッションを開始したルートの secretlint で機密情報を検査します。どちらにも secretlint がない場合は、検査を省略したことを表示します。secretlint の警告は他の検査結果より先に表示し、検出した値は表示しません。

## テスト

`checks.mjs` に検査処理を、`handle-event.mjs` にクライアントごとの入力の解釈と応答処理をまとめています。
`checks.test.ts` で検査の判定を、`handle-event.test.ts` で Node.js プロセスの標準入出力を確認します。

```bash
pnpm exec vitest run --project unit hooks/
```
