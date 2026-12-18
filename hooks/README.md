# Agent Hooks

このディレクトリには、Claude CodeとCodexで共有するHookの実行スクリプトを配置します。実行処理を各Agentの設定ディレクトリに重複して配置しない方針です。

## 構成

- `.claude/settings.json`: Claude Codeのイベントと共通スクリプトの対応付け
- `.codex/hooks.json`: Codexのイベントと共通スクリプトの対応付け
- `hooks/*.sh`: 既存の検査処理（実装の共通部分）
- `hooks/codex-adapter.mjs`: Codexの`apply_patch`イベントを、既存スクリプトの`tool_input.file_path`形式に変換するアダプター

Claude Codeでは既存のPrompt検査、コミット・プッシュ時のGitleaks、編集前のテーマ設定確認、編集後のLint・関連テスト・secretlint、終了時の型チェックと単体テストを維持します。

Codexでも対応するイベントから共通スクリプトを呼び出します。CodexのプロジェクトHooksは信頼済みプロジェクトで有効にし、`/hooks`で内容を確認してください。

## 制約

- Codexの編集前後チェックは現在`apply_patch`イベントを対象とします。ほかのファイル編集手段をすべて検出するわけではありません。
- Agentによってイベント名、入力JSON、終了コードの解釈が異なります。設定を共通化しても完全に同一の動作になるとは限りません。
- 必須の検査はCIとLefthookでも継続します。Agent Hooksだけをセキュリティ境界として扱わないでください。
- 動作にはNode.js、Bash、既存の開発用ツール群が必要です。

## 動作確認

各AgentでHooksを有効化した上で、テスト用のファイル編集・終了操作を実行し、意図したイベントで検査が実行されることを確認してください。静的なJSON検証だけではイベントの発火やブロック動作までは保証できません。
