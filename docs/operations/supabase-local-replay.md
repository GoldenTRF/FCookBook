# Local Supabase replay

The owner confirmed the Auth/profile baseline replay in the disposable PostgreSQL suite with two passing checks. The owner also started the full Supabase stack from an isolated workspace using CLI 3.5.0. The architect verified the migration history and ran a local Auth API smoke check. The [verification record](../verification/supabase-local-replay-2026-12-07.md) describes successful signup and the recipe-grant discrepancy. Save any status output privately because it includes local keys.

From the FCookBook repository root in zsh, create a temporary workspace and copy the four migrations.

```zsh
FCOOKBOOK_REPLAY_DIR="$(mktemp -d "${TMPDIR:-/tmp}/fcookbook-supabase-replay-XXXXXXXX")"
npx --yes supabase@3.5.0 init --workdir "$FCOOKBOOK_REPLAY_DIR" --agent no
mkdir -p "$FCOOKBOOK_REPLAY_DIR/supabase/migrations"
cp supabase/migrations/20261204000000_auth_profiles_baseline.sql \
   supabase/migrations/20261204000100_recipes.sql \
   supabase/migrations/20261204000200_recipe_ingredients.sql \
   supabase/migrations/20261207000000_align_recipe_api_grants.sql \
   "$FCOOKBOOK_REPLAY_DIR/supabase/migrations/"
printf 'Local replay directory: %s\n' "$FCOOKBOOK_REPLAY_DIR"
```

Start the stack in the same terminal. Initial startup may pull Docker images. If startup reports occupied ports, report the error and retain the other local stack.

```zsh
npx --yes supabase@3.5.0 start --workdir "$FCOOKBOOK_REPLAY_DIR"
```

Expected result is a healthy local stack after applying the four migrations in timestamp order. Report success and the temporary directory path, or the relevant error with credentials removed. Keep the stack running for local Auth, least-privilege and migration-history checks. The temporary workspace contains its own CLI configuration and uses no hosted project link.

The local Auth API check used a synthetic account to verify pending profile creation and metadata isolation. The owner then applied the ACL migration to the running stack and MCP/API-side catalog comparison confirmed local and production schema parity for the application objects covered by the manifest. The PostgreSQL fixture remains useful for checking approved-member writes and Auth deletion.

See the [Supabase CLI local development guide](https://supabase.com/docs/guides/local-development/cli/getting-started).
