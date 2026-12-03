---
name: create-unit-test
description: Use when writing unit tests, creating test files, or when `/create-unit-test` is invoked. Triggers proactively when implementing new functions or modules that need test coverage.
---

# Create Unit Test

## Overview

Write unit tests for this project using Vitest. Tests are co-located with source files and written in Japanese.

## When to Trigger

- User asks to write or add tests
- User invokes `/create-unit-test`
- A new function or module is implemented that lacks tests
- Refactoring existing code that has no test coverage

## Usage

```text
/create-unit-test [file-path]
```

- `file-path` (optional): Path to the source file to test (e.g., `src/entities/todo.ts`)

## Procedure

### Step 1: Identify the target

- **Argument provided**: Use the specified file path as the target source file
- **No argument**: Search for source files that lack a corresponding test file and propose candidates to the user

```bash
# Find source files without tests
find src \( -name '*.ts' -o -name '*.tsx' \) ! -name '*.test.*' ! -name '*.stories.tsx' ! -name '*.d.ts' | while read -r f; do
  dir=$(dirname "$f"); base=$(basename "${f%.*}"); ext="${f##*.}"
  test_name="$(printf '%s' "${base:0:1}" | tr '[:upper:]' '[:lower:]')${base:1}.test.$ext"
  [ ! -f "$dir/$test_name" ] && echo "$f"
done
```

If multiple files are found, present the list and ask the user which file(s) to test.

### Step 2: Read and analyze the source file

Read the target source file to understand:

- Exported functions and their signatures
- Branches (if/else, switch, ternary, early return) — `test-standards.md` tests branches only
- Dependencies that may need mocking

### Step 3: Create the test file

- **Location**: Same directory as the source file
- **Naming**: camelCase name + `.test.ts` or `.test.tsx` (e.g., `todo.ts` → `todo.test.ts`, `TodoAddForm.tsx` → `todoAddForm.test.tsx`)

### Step 4: Write tests following the template

```typescript
import { describe, expect, it } from 'vitest';

import { schema } from '@/entities/todo';

const validInput = {
  createdAt: '2026-01-01T00:00:00.000Z',
  id: 'db2438cb-c54c-482c-9365-2f581bdc74bd',
  isCompleted: false,
  title: 'タスク',
};

describe('schema', () => {
  it('titleが空文字の場合、パースが失敗すること', () => {
    const actual = schema.safeParse({ ...validInput, title: '' }).success;

    const expected = false;
    expect(actual).toBe(expected);
  });

  it('titleが1文字の場合、パースが成功すること', () => {
    const actual = schema.safeParse({ ...validInput, title: 'a' }).success;

    const expected = true;
    expect(actual).toBe(expected);
  });
});
```

### Step 5: Run and verify

```bash
pnpm exec vitest run src/entities/todo.test.ts
```

### Step 6: Compliance check

Read `.claude/rules/test-standards.md` and verify the written tests comply with **every rule** defined there. If any rule is violated, fix the test before proceeding.
