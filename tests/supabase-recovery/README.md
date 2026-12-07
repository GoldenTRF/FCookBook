# Update acknowledgement rollback verification

Run all commands from `/Users/dpankov/Projects/Personal/FCookBook`. Use a new disposable PostgreSQL container with no network, published ports, mounted data or production credentials.

```sh
docker run --detach --rm --name fcookbook-recipes-test-recovery --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-recovery pg_isready -U postgres -d recipes_test
RECOVERY_TEST_CONTAINER=fcookbook-recipes-test-recovery node --test tests/supabase-recovery/update-rollback.integration.mjs
```

Wait for `pg_isready` to report that the database accepts connections. The runner admits only a running container with the recipe test prefix, test label and disabled network. Each case resets `public` and `auth` in the disposable `recipes_test` database. Run the cases sequentially in their own container.

The three cases cover:

- The legacy fixture and both recipe migrations support a stored recipe. The original notification migration permits an approved member to save and read a preference and denies a pending member.
- The rollback removes the acknowledgement table and both exact RPC signatures from a database with a saved acknowledgement. A complete database dump must then equal the dump taken before the notification migration, including the recipe rows, Auth and profile rows, schema, RLS and grants.
- An unexpected view referencing the acknowledgement table causes the rollback to fail. The post-failure dump must equal the dump taken with the view and saved acknowledgement present.

Expected Red before the rollback SQL exists: **1 pass, 2 failures**. The successful-rollback case reports `update acknowledgement table still exists`, and the dependency case reports the missing expected exception for `rollback must reject the unexpected dependent view`. Infrastructure or fixture failures do not establish Red. Expected Green after the rollback SQL is added: **3 passes**. The test executes `docs/operations/sql/rollback-update-acknowledgements.sql` as written and does not exercise the owner's private acknowledgement backup or inspect the hosted database.

The SQL fixture is a byte-for-byte copy of `supabase/migrations/20261204000300_update_acknowledgements.sql` from the saved issue #19 worktree. Its SHA-256 is `e05f8c2dd320e8c4223a4d0281a6013160a82b765330a5c2a6c0015280c65994`. It belongs to this test suite and is outside the deployment migration directory.

```sh
docker stop fcookbook-recipes-test-recovery
```
