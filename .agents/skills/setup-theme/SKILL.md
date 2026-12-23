---
name: setup-theme
description: Use when configuring the template's accent color, corner radius, appearance and voice, or before editing src/ when themeConfig.isConfigured is false.
---

# Set up the theme

Read `src/helpers/theme.ts`. In a project created from the template, the edit hook allows only this file under `src/` until setup is complete.

## Collect the design choices

Ask for any missing choices in Japanese. Use the client's question UI when available or ask in chat. Wait for the user's answers before editing. Present the following labels and map them to their values.

- **一番伝えたい印象は？** Use the presets from `packages/ui/src/theme/accentPresets.ts` or a custom six-digit hex color.
  - 信頼・誠実（王道の青） → `blue` (`#228be6`)
  - 知的・先進的（青紫） → `blue-violet` (`#4938d1`)
  - 安心・成長（緑系） → `green` (`#40c057`)
  - 情熱・活力（赤系） → `red` (`#fa5252`)
- **インターフェースの丸みは？** Map 丸み控えめ（フォーマル・硬派） to `xs`, 標準的な丸み（無難） to `md`, しっかり丸み（親しみやすい） to `lg`, or 大きな丸み（ポップ） to `xl`.
- **配色モードは？** Map ライトのみ to `light` or ダークのみ to `dark`. The current `UiProvider` fixes the appearance, so switching modes requires separate work.
- **文言の話し方は？** Map かしこまった to `formal`, スタンダード to `standard`, or やさしい・寄り添う to `friendly`. This guides copy under `.agents/rules/design-copy.md` and has no runtime effect.

If the user chooses red, explain that it also signals errors and dangerous operations under `.agents/rules/design-layout.md`.

## Apply and verify

1. Validate the selected value against `^#[0-9a-fA-F]{6}$`. Substitute it in the following command and run it from the repository root.

   ```bash
   pnpm --filter @template/ui run generate-accent-colors '<#rrggbb>'
   ```

2. Use the generated `accentColors` and `accentShade` unchanged. The generator may choose a darker shade to reach 3:1 contrast against white. If it fails, report the failure and stop. Never write the palette by hand.
3. Update those fields plus `radius`, `appearance`, and `voiceAndTone` in `src/helpers/theme.ts`, then set `isConfigured: true`. Keep `fontFamily` and `fontFamilyMonospace`.
4. Use the `create-favicon` skill with the selected accent. If the app is still named `Next.js Template`, confirm its name with the user first.
5. Run `pnpm test` and check the Storybook accessibility results. If contrast fails, report the affected color pair and ask about choosing another color. For dark mode, verify the main screens because text overrides such as `dimmed` were measured in light mode.
6. Summarize the choices and verification results in Japanese.
