#!/bin/bash

# Stop: Claude Code が返答を終える前に、未コミットの .ts / .tsx があれば型チェックと unit のテスト全体を流す。
# 編集ごとの lint-and-test.sh は書き換えたファイルしか見ないため、ファイルをまたぐ型の崩れや
# 関係の遠いテストの失敗はここで拾う。Storybook（a11y）のプロジェクトは pre-push の pnpm test に任せる。
# 失敗したら停止を止めて（decision: block）、エラー内容を Claude に返し修正を続けさせる。
# 前回成功したときから .ts / .tsx の中身が変わっていなければ、何もしない（会話だけのターンで待たせないため）。

INPUT=$(cat)

cd "$CLAUDE_PROJECT_DIR" || exit 0

if ! git status --porcelain --untracked-files=all | grep -qE '\.tsx?$'; then
  exit 0
fi

# 未コミットの .ts / .tsx の中身から指紋を作り、前回成功時と同じなら何もしない。
# 保存先は .git の中なのでコミットされず、上書きするだけなので増えない
HASH_FILE="$(git rev-parse --git-dir)/claude-verify-on-stop.hash"
CURRENT_HASH=$(
  {
    git diff HEAD --binary -- '*.ts' '*.tsx'
    git ls-files --others --exclude-standard -z -- '*.ts' '*.tsx' | xargs -0 cat 2> /dev/null
  } | shasum | cut -d' ' -f1
)
if [ -f "$HASH_FILE" ] && [ "$(cat "$HASH_FILE")" = "$CURRENT_HASH" ]; then
  exit 0
fi

OUTPUT_DIRECTORY=$(mktemp -d)
trap 'rm -rf "$OUTPUT_DIRECTORY"' EXIT

pnpm typecheck > "$OUTPUT_DIRECTORY/typecheck" 2>&1 &
TYPECHECK_PID=$!
pnpm exec vitest run --project unit > "$OUTPUT_DIRECTORY/test" 2>&1 &
TEST_PID=$!

RESULTS=""

if ! wait "$TYPECHECK_PID"; then
  RESULTS="$RESULTS\n\nType errors:\n$(cat "$OUTPUT_DIRECTORY/typecheck")"
fi

if ! wait "$TEST_PID"; then
  RESULTS="$RESULTS\n\nTest failures (unit):\n$(cat "$OUTPUT_DIRECTORY/test")"
fi

if [ -z "$RESULTS" ]; then
  echo "$CURRENT_HASH" > "$HASH_FILE"
  exit 0
fi

# すでにこの hook で一度止めている場合は、無限ループを避けるため停止は止めずにユーザーへ知らせる
if [ "$(echo "$INPUT" | jq -r '.stop_hook_active // false')" = "true" ]; then
  jq -n '{systemMessage: "型チェックまたは unit のテストが失敗したままです。pnpm typecheck と pnpm test を確認してください。"}'
  exit 0
fi

echo -e "Typecheck or unit tests failed. Fix them before finishing.$RESULTS" | jq -Rs '{decision: "block", reason: .}'
exit 0
