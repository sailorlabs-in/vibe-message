# Legacy SQL (historical, do not run)

These are the manual SQL scripts the old `apps/server` used before the schema
was managed by TypeORM migrations. They are kept for reference only.

The schema is now owned by the TypeORM migrations in
`libs/persistence/database/src/lib/migrations/`. The baseline migration
`1767000000000-InitialSchema` creates the full schema on an empty database
and does nothing on a database that already has it (an existing `users`
table), so production databases built from these scripts plus the old
`synchronize: true` keep working unchanged.

Add schema changes as new TypeORM migrations, never as files here.
