# Supabase post-rollback inventory

On 2026-12-07 the owner reported successful execution of the reviewed issue #19 SQL in SQL Editor for project `yzjuwjcurtxiqhfdmfsk`. The owner explicitly waived backup for this operation and accepted the loss of the single acknowledgement row. MCP confirmed the project URL and used read-only catalog queries for verification.

- `to_regclass('public.update_acknowledgements')`, `to_regprocedure('public.get_update_acknowledgement()')`, and `to_regprocedure('public.acknowledge_update(text)')` all returned NULL.
- `to_regclass('supabase_migrations.schema_migrations')` returned NULL.
- The same seven remaining public tables from the precheck are present. These are `profiles`, `ingredients`, `recipes`, `recipe_categories`, `recipe_category_memberships`, `recipe_ingredient_memberships` and `recipe_links`. All have RLS enabled.
- Both `save_recipe` overloads and the recipe and ingredient RPCs remain present. The active `on_auth_user_created` trigger on `auth.users` still invokes `public.handle_new_user()` after inserts.

These checks verify catalog state. No application rows were read or compared and no live browser or Auth smoke checks were run. Rollback SQL and its isolated owner-confirmed Red/Green tests did not change.

## Legacy schema evidence for the baseline

The live profile table is owned by `postgres`. Its enum order is `admin, member` and `pending, approved, rejected, blocked`. The UUID primary key references `auth.users(id)` with delete cascade. `username` is unique and checked against `^[a-z0-9_]{3,24}$`. The role and status default to `member` and `pending`. `created_at` defaults to `now()`. The nullable reviewer reference uses delete set null. The catalog also contains `profiles_status_idx` on `status`.

RLS is enabled and not forced. The two authenticated SELECT policies use `id = (SELECT auth.uid())` and `(SELECT public.is_admin())`. The profile ACL is `{postgres=arwdDxtm/postgres,service_role=Dxtm/postgres,authenticated=r/postgres}`; there are no column ACLs.

MCP captured the four function definitions. All use owner `postgres`, security definer and an empty search path. Only `is_approved()`, `is_admin()` and `review_user(uuid,user_status)` have authenticated execution grants. The signup trigger validates the synthetic email and creates a pending member. The review RPC uses stored approval/admin checks and protects administrator targets. The recorded function body MD5s are:

| Function | MD5 |
| --- | --- |
| `handle_new_user()` | `06aac53aeb118ae6cce9bb99486bdca2` |
| `is_admin()` | `2f6fea3a709d5ac1e59584a83d3aadf2` |
| `is_approved()` | `b5c1902c3e2cb96c2bdee14af8be9162` |
| `review_user(uuid,user_status)` | `e29a1892a2b538265b9d51c4f5959282` |

The catalog has separate default ACL entries for `postgres` and the platform role `supabase_admin`. Verify effective grants on local replay because defaults may differ. The public `rls_auto_enable()` function backs the `ensure_rls` event trigger. Treat it separately from the application baseline while checking stack setup and its provenance.

Follow-up catalog checks found no user-defined triggers on `public.profiles`. All seven application tables have owner `postgres`, RLS enabled and unforced, and the same directly recorded ACL as `profiles`. Installed extensions in the captured environment are `pg_stat_statements` 1.11, `pgcrypto` 1.3, `plpgsql` 1.0, `supabase_vault` 0.3.2 and `uuid-ossp` 1.1. This inventory does not establish a dependency on every installed extension.

The evidence supports preparing a baseline for the profile and Auth objects before migrations 001 and 002. Implement only after a focused executable Red for replay. Compare recipe-side schema and authorization after replay before registering existing migration versions in production.
