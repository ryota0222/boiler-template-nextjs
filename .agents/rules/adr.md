---
description: Conventions for writing and editing Architecture Decision Records in docs/adr/
paths: ['docs/adr/**']
---

# ADR Conventions

Create a new ADR with the `create-adr` skill, starting from `docs/adr/template.md`. The rules below also apply when editing an existing ADR. ADRs are written in Japanese.

## Accepted ADRs Are Not Rewritten

- Once an ADR is `Accepted`, do not change its decision, background, or alternatives. Only fix typos and broken links
- When a decision changes, write a new ADR and set the old one's status to `Superseded by ADR-NNNN`
- Keep superseded ADRs in place; they record why the earlier choice was made

## Write the Background for Readers Without the History

- State why the decision is needed, briefly, so that someone who joins later understands it without the conversation that led to it
- Do not describe one person's working circumstances (e.g., "I was copying files by hand"). Describe the requirement and, if there is one, the concrete risk it addresses

```markdown
<!-- Good -->

エージェントが使うスキルやプラグインは、チーム全員が同じ版を使う必要がある。自動更新を各自が有効にしていると、確認していない版が入り、悪意のあるコードが混ざっていても気づけない。

<!-- Bad: one person's circumstances -->

commit スキルを my-claude-code から手でコピーしていて、ずれるのが面倒だった。
```

## Decide Against the Stated Criteria

- List the criteria under the `判断基準` (decision drivers) heading before comparing the options, and explain the decision in terms of those criteria
- If a criterion is added after the comparison, re-check every option against it

## Cite Facts

- Give every fact about a candidate (stars, downloads, versions, release dates, features) a link to its official source: the repository, documentation, or release notes
- Write numbers as approximate and dated where they change over time (e.g., `GitHub ⭐ 約 4,500（2026-12-03 時点）`)
- If something could not be verified, put it under the `まだ確かめていないこと` (not yet verified) heading instead of stating it as fact

## Keep the Index Up to Date

- Every time an ADR is added or its status changes, update the table in `docs/adr/README.md` in the same commit
