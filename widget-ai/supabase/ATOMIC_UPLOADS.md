# Atomic admin uploads

## Status and safety

The preview and published app share the same Supabase database. Never test
uploads against that database using synthetic records.

The prepared function and server helper are **not activated in the upload routes
yet**. Existing upload admission protections are active; the old batch-writing
behavior remains until migration installation and route activation are coordinated.

## Installation (manual, existing Supabase project)

1. Confirm that you are in the intended Supabase project and have a recent backup.
2. Open the SQL editor and run `migrations/20261026_atomic_admin_uploads.sql`.
3. This installs a function and restricts execution to `service_role`. Installation
   does not insert, delete, or rewrite existing records and does not change the
   browser's read permissions. It can be run again safely. A preflight check stops
   installation if any required existing table/column is missing.
4. Confirm success before activating the prepared `saveAtomicUpload` helper in
   the four server upload handlers. That activation must remove the old batch
   inserts and pre-insert deletes. Keep existing CSV parsing and field mappings.
5. Apply this SQL separately from publishing the application; it is an external
   Supabase migration, not an application startup or build step.

Each file upload will be one transaction. Pilot/projection history remains;
bid periods and AE award dates are replaced only within the successfully committed
transaction. Different uploaded files remain separate operations.

The helper fails explicitly if the function is missing; it never retries using
unsafe legacy writes. If a network interruption makes the response uncertain,
check the dataset before retrying: a committed upload cannot be undone by a lost
HTTP response.

## Isolated verification

Run `npm test` for fast server/client utility tests and `npm run test:upload-db`
for actual PostgreSQL transaction tests.

The database tests require PostgreSQL 16+ binaries (`initdb`, `pg_ctl`, `psql`).
They create a temporary local cluster with a private Unix socket, synthetic
tables/roles, and a minimal environment. They never read application connection
settings or connect to Supabase. The cluster is stopped and removed afterward.

These tests verify rollback, permissions, validation, and replacement scope using
synthetic schemas. The real Supabase schema and permissions still need to be
confirmed before activation; do not claim live upload verification from these tests.
