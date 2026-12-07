# Full local Supabase replay and grant comparison

The owner started CLI 3.5.0 with the standard PostgreSQL 17 stack in a fresh temporary directory on 2026-12-07. The three copied migration hashes matched the repository. A local read-only catalog query through the explicitly named replay container found exactly versions `20261204000000`, `20261204000100` and `20261204000200`. All seven public application tables had RLS enabled.

The architect called Auth and PostgREST only on loopback against the disposable stack. Signup with synthetic credentials and supplied administrator/approved metadata returned HTTP 200. The signed-in account could read exactly its own profile with the stored `member/pending` values. The approval RPC returned false. A recipe query returned an empty result. The clean database had no recipe data, so that last observation checks the API path and does not by itself prove denial against a populated database. The guarded PostgreSQL suite covers authorization against recipe data. No local passwords, tokens or administrative keys are recorded here.

## Observed grant difference

The `profiles` table and its four Auth/profile functions have the expected direct ACLs. The six recipe/ingredient tables on a fresh stack inherited explicit `SELECT`, `INSERT`, `UPDATE` and `DELETE` grants for `service_role` in addition to `TRUNCATE`, `REFERENCES`, `TRIGGER` and `MAINTAIN`. Production has only the latter four direct privileges for that role. The eight recipe/ingredient routine signatures also inherited `service_role` execution in the replay, while the live production catalog has no such direct grant. Authenticated role grants and RLS remain present in both catalogs.

The existing recipe migrations revoke grants for the browser roles and PUBLIC. They leave the service role's default grants in place. The two environments have different default grants, which accounts for this replay result.

The owner confirmed the requested Red on the current chain using `BASELINE_TEST_CONTAINER=fcookbook-recipes-test-baseline node --test tests/supabase-baseline/auth-profiles.integration.mjs`. The expected result was one passing test and a failure with `Fresh replay must preserve production recipe privileges for service_role`. The owner confirmed the requested result without supplying raw output. Local catalog evidence independently confirms the unexpected production mismatch.

The change belongs in `20261207000000_align_recipe_api_grants.sql`. Its scope covers the six affected tables and eight recipe signatures. Migrations 001 and 002, browser grants, owner grants, and database-wide default grants are outside its scope. The owner runs Green and then applies the pending version to the isolated local stack. Production history registration and staging remain pending.

## Post-migration comparison

The owner supplied CLI output explicitly targeting the local stack on `127.0.0.1:54322`, applying `20261207000000_align_recipe_api_grants.sql`, and reporting the local database up to date. The architect independently observed all four versions in its migration journal. The same SQL manifest query produced identical results locally and in production for seven public application tables, twelve application functions, the Auth registration trigger and the nine fixed recipe categories. Table comparisons covered owners, direct grants, column definitions and grants, defaults, constraints, indexes, and RLS policies and flags. Function comparisons covered owners, direct grants and definition hashes. ACL entries were sorted for comparison. The platform-owned RLS event trigger function, service configuration, account and recipe data were outside this comparison.

The owner separately confirmed the focused PostgreSQL integration result after the ACL migration. The CLI result and the manifest comparison are independent evidence. Developer and architect review after Green found the grant lists correspond to one operation per scope and both recipe save overloads are explicit. Keep the statements readable and leave them unchanged. The initial staging project is `ysncsphnwaizkeilvcvp`. Its first rollout is pending owner execution.
