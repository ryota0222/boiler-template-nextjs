---
description: Conventions for GitHub Actions workflow files
paths: ['.github/workflows/*.yaml', '.github/workflows/*.yml']
---

# GitHub Actions Conventions

## File Extension

- Use `.yaml` (never `.yml`)

## File Naming

- Use action-based names (verb + noun)
  - Good: `run-ci.yaml`, `deploy-production.yaml`, `check-lint.yaml`
  - Bad: `ci.yaml`, `production.yaml`, `lint.yaml`

## Action Version Pinning

- Pin actions by full commit SHA (never use tags directly), with the full version tag as a comment. A tag can be moved to other code if the action's repository is compromised, while a commit SHA always names the same code ([GitHub Docs](https://docs.github.com/en/actions/reference/security/secure-use#using-third-party-actions)). The comment shows which version the SHA is

```yaml
# Good
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1

# Bad
- uses: actions/checkout@v7
```
