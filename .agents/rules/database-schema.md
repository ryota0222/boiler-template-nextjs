---
description: Rules for the Prisma schema and migrations in prisma/
paths: ['prisma/**']
---

# Database Schema and Migration Rules

The commands are in `AGENTS.md` ("Database Setup"). How to write queries is in `gateways.md` ("Database Queries").

## Indexes

- Add `@@index` on the foreign-key field of a relation, unless `@id` or `@unique` already covers it. PostgreSQL does not index the referencing column of a foreign key, so without the index a join, or a delete of the parent row, scans the whole child table ([PostgreSQL: Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html))
- Add an index for the fields a query on a growing table filters or sorts by (`where`, `orderBy`)

```prisma
model Comment {
  id     String @id @default(uuid()) @db.Uuid
  todoID String @db.Uuid
  todo   Todo   @relation(fields: [todoID], references: [id], onDelete: Cascade)

  @@index([todoID])
}
```

## Referential Actions

- Write `onDelete` on every relation. When it is left out, Prisma uses `Restrict` for a required relation and `SetNull` for an optional one ([Prisma: Referential actions](https://www.prisma.io/docs/orm/prisma-schema/data-model/relations/referential-actions)), and a reader cannot tell whether that was chosen

## Migrations

- Commit a change to `prisma/schema.prisma` together with the migration that `pnpm run db:migrate` creates for it
- Do not edit or delete a migration that is already on `main`. `migrate dev` then asks to reset the database, and `migrate deploy` only warns ([Prisma: Development and production](https://www.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production)). Correct it with a new migration
- Read the generated SQL before committing it. Prisma writes a renamed field as `DROP COLUMN` and `ADD COLUMN`, which loses the data; edit the SQL to `RENAME COLUMN` ([Prisma: Customizing migrations](https://www.prisma.io/docs/orm/prisma-migrate/workflows/customizing-migrations))
- Migrations run before the new app version rolls out (`AGENTS.md`, "Migrations in production"), so the previous version runs on the new schema for a while. Keep every migration compatible with the previous version: split a dropped or renamed column, a changed type, or a new required column without a default into steps (expand and contract, same page)
