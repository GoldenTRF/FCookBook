# Auth and profile baseline replay

Run from `/Users/dpankov/Projects/Personal/FCookBook` with the project's Node version. Use a disposable PostgreSQL container with no network or mounted data. The fixture resets the `public` and `auth` schemas in the guarded `recipes_test` database.

```sh
docker run --detach --rm --name fcookbook-recipes-test-baseline --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-baseline pg_isready -U postgres -d recipes_test
```

Wait for PostgreSQL to report that it accepts connections. If the dedicated container already exists and is running, reuse it. Run the existing recipe integration suite first and retain the result as the affected baseline.

```sh
node tests/recipes-db/run.mjs --container fcookbook-recipes-test-baseline
```

Run the focused test after the existing suite finishes.

```sh
BASELINE_TEST_CONTAINER=fcookbook-recipes-test-baseline node --test tests/supabase-baseline/auth-profiles.integration.mjs
```

Expected Red before the baseline SQL exists is one passing harness test and one failing replay test. The fixture signup succeeds and the replay fails with `Auth signup did not create a member/pending profile because public.profiles is absent`. Container, connection, command or fixture errors do not establish Red.

The owner reported Green for the existing recipe suite. During the first focused run, a successful fixture signup and correct identity appeared in the output, but the stand assertion incorrectly expected adjacent lines. The replay case failed as expected with `f` instead of `t` and the missing-profile message above. The test developer fixed the stand assertion while preserving the feature assertions. The owner repeated the command before implementation and confirmed one pass and one failure.

After implementation the owner reran the same focused command and confirmed both checks passed. The architect compared all four function bodies against the catalog hashes and reviewed the migration. The migration is already ordered before 001 and 002 and has no duplicated Auth object or repeated grant statement to refactor. No refactoring is warranted for this cycle. Real managed Auth remains a separate verification step.

Expected Green after adding `supabase/migrations/20261204000000_auth_profiles_baseline.sql` is two passes. Replay verifies signup and rejected signup, metadata isolation, browser access and direct-write denial, service role SELECT and UPDATE denial, administrator review and affected-user permissions. It then applies both recipe migrations and checks recipe persistence and Auth deletion. The fixture emulates only the Auth boundary and runs against PostgreSQL. A fresh local Supabase stack will still need replay and real Auth API verification before staging.

```sh
docker stop fcookbook-recipes-test-baseline
```
