# Agent Hooks

Claude CodeとCodexから共有するHooksの検査処理は、このディレクトリで管理します。Agent固有の処理と共通検査を分離し、JavaScript（ES Modules）とVitestで検証します。

## ファイル構成

- `checks.mjs`：Secret Scan、テーマ設定ガード、編集後検証、Git操作時の検証、終了時の型チェック・テスト
- `events.mjs`：Claude Code／Codexのツール入力と共通イベントへの変換、各Agentへの返答形式
- `run.mjs`：各イベントを実行する共通エントリーポイント
- `hooks.test.ts`：検査・イベント変換・ブロック通知のVitestテスト
- `.claude/settings.json`：Claude Code固有のイベント登録
- `.codex/hooks.json`：Codex固有のイベント登録

ファイル編集ではClaude Codeの`Edit`／`Write`とCodexの`apply_patch`を共通のファイル一覧に変換します。Agent Plugins 1.1の`file.modify` Tool Profileの入力も扱えますが、**今回のPRはAgent PluginsのPlugin配布・自動登録そのものは行いません。**

## テスト

```bash
pnpm exec vitest run --project unit hooks/hooks.test.ts
```

通常の`pnpm test`とCIのunitテストにも含まれます。

## 制約

- CodexのプロジェクトHooksは信頼済みの設定だけが実行されます。`/hooks`で確認してください。
- 編集後のチェックは、Agentがツールイベントとして通知した変更を対象とします。Shellからの任意のファイル変更をすべて追跡するわけではありません。
- 既存のLefthook／CIを引き続き品質ゲートとして利用します。Agent Hooksだけをセキュリティ境界とみなしません。
- 運用時はNode.jsとプロジェクトの開発依存パッケージが必要です。
