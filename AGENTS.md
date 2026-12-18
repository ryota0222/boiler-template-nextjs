# Agent Guidelines

This Next.js App Router template uses Node.js 24, ESM, and Mantine. See [README.md](./README.md) for setup and commands.

## Before you start

- If your client does not automatically load matching rules, read the applicable rules in `.agents/rules/` before editing. Check the `paths` globs in the YAML frontmatter against repository-relative paths, honor exclusions, and apply rules without `paths` to all work. Repeat when the scope changes.
- For code reviews, also follow [REVIEW.md](./REVIEW.md) and flag security and data-loss risks even in generated files and CI changes.
- Verify library, SDK, CLI, and service behavior against current official docs or release notes using Context7 or web search.
- For symbol, call-path, or impact queries, initialize the codegraph MCP index once per clone with `codegraph init`.
- Name branches `feature/<kebab-case-name>`, `fix/<kebab-case-name>`, or `chore/<kebab-case-name>`.

Shared skills live in `.agents/skills/<name>/SKILL.md`. If a skill is unavailable in your client, read its file and follow the steps directly.

## Implementation

Start new endpoints and screens with `pnpm run generate api` or `pnpm run generate screen`. See the `add-web-api-endpoint` and `add-web-screen` skills in `.agents/skills/` for arguments.

### Layer boundaries

- Keep Route Handlers in `src/app/` limited to re-exporting controller handlers.
- Define shared endpoint methods, paths, schemas, and browser query and mutation options in `src/api/`.
- Wire gateway and presenter implementations only in controllers. Usecases contain business logic and depend on the gateway and presenter types under `src/usecases/<concept>/`. Gateways perform server I/O. Presenters build HTTP responses.
- Keep `src/entities/` limited to types and schemas. Put shared utilities and library configuration in `src/helpers/`. Keep the schema-specific Prisma client in `src/gateways/prismaClient.ts`.
- Co-locate tests with their source files.

### UI and accessibility

- Before implementing in `src/`, use the `setup-theme` skill if `themeConfig.isConfigured` is false. Keep accent color, radius, appearance, and voice and tone in `src/helpers/theme.ts`. The template maintenance checkout is exempt when `.agents/.template-dev` exists.
- Before editing screens or components, read the relevant `.agents/rules/design-*.md` files. Start with `design-recipes.md` for layouts and `ui-blocks.md` for reusable blocks. Keep each rule and its values in one file.
- Put feature-specific UI in `src/features/` and domain-independent components in `src/shared-components/`. Use Mantine directly without wrappers. Reuse blocks from `@template/ui` (`packages/ui`), which must never import from `src/`.
- Cover the states required by `.agents/rules/stories.md` in Storybook. Only rendered stories get axe checks. Serious and critical violations fail tests. Follow `.agents/rules/design-a11y.md` and use `.agents/rules/e2e-test-standards.md` for page-level checks.

### State management

- Use TanStack Query for server data in `api/<concept>/queries.ts` and `mutations.ts`. Never use `useOptimistic` for server state.
- Default to optimistic mutations only when all three preconditions in `.agents/rules/state-management.md` hold. Follow its four steps and prohibited-operation rules.
- Use Zustand in `stores/<name>/` for shared client UI state and `useState` for component-local state.

## Database

- Leave `.env` creation to the user. Never read or edit it. You may edit `.env.example`. Export local connection strings in the shell when needed.
- Use a local PostgreSQL database for `DATABASE_URL_TEST` with a distinct name ending in `_test` and no URL query parameters. Never use shared or production credentials for tests.
- After editing `prisma/schema.prisma`, run `pnpm run db:migrate` followed by `pnpm run db:generate`.
- Never bypass the consent check for `prisma migrate reset`. Use `pnpm run db:seed` for development data.
- Build the `migrator` image for the deployment architecture. Run it once before rollout, never on application container startup.

Example local connections:

```bash
export DATABASE_URL='postgresql://postgres:postgres@localhost:5432/app'
export DATABASE_URL_TEST='postgresql://postgres:postgres@localhost:5432/app_test'
```

## Verification

After each subagent task, the main session must run the checks below, fix failures, then commit. Do not defer verification until all tasks are complete.

- Run `pnpm lint`, `pnpm typecheck`, and `pnpm test` (unit and Storybook).
- For `src/gateways/` changes, also run `pnpm run db:up` and `pnpm test:db`. The default suite excludes DB tests.
- For changes to `plopfile.ts` or `plop-templates/`, run `pnpm test:generators`.
- Check shell scripts with `pnpm run lint:sh` and `pnpm run format:sh`. Apply formatting with `pnpm run format:sh:fix`.
- Run `pnpm run scan:secretlint` for secrets. Limit exceptions to confirmed false positives in `.gitleaks.toml` or `.secretlintignore`.

## CI and dependencies

- Add quick checks as steps in the existing `checks` job. Set `timeout-minutes` on every job. Gate expensive checks with `.github/actions/detect-changes` and run them when the base commit is unknown. Keep CI security checks enabled even for docs-only changes.
- Preserve Takumi Guard in CI and copy `.npmrc` into both Docker install stages (`deps` and `deps-migrator`).
- For `ERR_PNPM_NO_MATURE_MATCHING_VERSION`, wait or widen the compatible range in `package.json`. Do not add `minimumReleaseAgeExclude` entries.
- Keep `@prisma/client` in `knip.ignoreDependencies`. The generated client imports it from a gitignored directory.
