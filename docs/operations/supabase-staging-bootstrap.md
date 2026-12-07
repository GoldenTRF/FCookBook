# First staging migration rollout

The owner supplied staging project `ysncsphnwaizkeilvcvp`. The production project is `yzjuwjcurtxiqhfdmfsk`. The current MCP connection uses production. The owner runs the rollout with Supabase CLI 3.5.0 using the staging Session pooler URL. The initial dry-run with the project reference selected the correct project but stopped because the direct endpoint required IPv6.

## Check the target

Open SQL Editor in [the staging project](https://supabase.com/dashboard/project/ysncsphnwaizkeilvcvp/sql/new). Run this read-only query before the first rollout.

```sql
SELECT to_regclass('auth.users')::text AS auth_users,
       to_regclass('supabase_migrations.schema_migrations')::text AS migration_history,
       (SELECT count(*) FROM pg_class
        WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')) AS public_tables;
```

Expect `auth.users`, a null migration history, and zero public tables. An existing history relation or application table calls for checking the actual staging state before applying the baseline. The single production project in MCP remains available for independent comparison.

## Preview and apply

Use the repository root on `chore/supabase-environments` and the current four migration files. Open [Connect for staging](https://supabase.com/dashboard/project/ysncsphnwaizkeilvcvp?showConnect=true&method=session). In **Direct → Connection string → Session pooler**, copy the PostgreSQL URI from the dashboard. Its username is `postgres.ysncsphnwaizkeilvcvp`, its host ends in `.pooler.supabase.com`, and the port is `5432`.

Replace the password placeholder locally. Percent-encode reserved characters in the password when constructing a URI. In zsh, read the full URI using hidden input, then keep the same shell for preview and apply. Disable shell tracing if it is enabled and omit connection details from any shared CLI output.

```zsh
unset SUPABASE_DB_PASSWORD
read -r -s 'FCOOKBOOK_STAGE_DB_URL?Staging Session pooler URI: '
printf '\n'
if [[ "$FCOOKBOOK_STAGE_DB_URL" == postgresql://postgres.ysncsphnwaizkeilvcvp:*@*.pooler.supabase.com:5432/postgres || \
      "$FCOOKBOOK_STAGE_DB_URL" == postgresql://postgres.ysncsphnwaizkeilvcvp:*@*.pooler.supabase.com:5432/postgres\?* ]]; then
    npx --yes supabase@3.5.0 db push --remote="$FCOOKBOOK_STAGE_DB_URL" --dry-run --skip-vault --agent no
else
    printf 'Expected the staging Session pooler URI on port 5432.\n' >&2
    unset FCOOKBOOK_STAGE_DB_URL
fi
```

Expect the explicit URL target and the pending list to contain these four files in order.

1. `20261204000000_auth_profiles_baseline.sql`
2. `20261204000100_recipes.sql`
3. `20261204000200_recipe_ingredients.sql`
4. `20261207000000_align_recipe_api_grants.sql`

When the target and list match, apply with the same URI in the same shell. The CLI shows its confirmation prompt before executing.

```zsh
npx --yes supabase@3.5.0 db push --remote="${FCOOKBOOK_STAGE_DB_URL:?Enter the staging Session pooler URI first}" --skip-vault --agent no &&
npx --yes supabase@3.5.0 migration list --remote="$FCOOKBOOK_STAGE_DB_URL" --agent no
unset FCOOKBOOK_STAGE_DB_URL
```

Expect all four versions in both the local and remote columns. Report the result with credentials removed. On failure, retain the error and skip further writes until the previously applied versions are checked. The application migrations include the fixed category dictionary. Private production rows and Auth identities are outside the migration files.

The owner supplied the successful stage migration list with all four matching versions. Run [the staging schema verification](supabase-staging-schema-verification.md), then verify real Auth with synthetic staging accounts. Supabase Auth settings and the `admin-delete-user` Edge Function are configured separately from database migrations. Automation activation and production history writes are separate steps.

See the [Supabase CLI push reference](https://supabase.com/docs/reference/cli/supabase-db-push) and [Session pooler connection details](https://supabase.com/docs/guides/database/connecting-to-postgres#shared-pooler-session-mode).
