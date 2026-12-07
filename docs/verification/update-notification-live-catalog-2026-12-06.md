# Issue #19 owner-supplied live catalog evidence

Status: inspected metadata supplied by the owner from SQL Editor, not an agent MCP connection or a completed rollback. Owner-designated project: `yzjuwjcurtxiqhfdmfsk`; SQL captured at `2026-12-06T20:42:11.854471+00:00`. The SELECT reports database `postgres`, session role `postgres`, PostgreSQL `17.12`. Project identity is owner-established through the Dashboard URL, not independently attested by `current_database()`.

## Observed feature objects

- `public.update_acknowledgements`: ordinary table, owner postgres, RLS enabled/not forced, no policies. Two nonnullable columns: `user_id uuid`, `version text`, neither with a default.
- Constraints: primary key on user_id; FK to `auth.users(id) ON DELETE CASCADE`; exact original canonical stable-version regex check. These match the feature migration preserved in stash/test fixture.
- Actual table ACL: `{postgres=arwdDxtm/postgres,service_role=Dxtm/postgres}`. No direct anon/authenticated/PUBLIC table grants appear. Service role's recorded privileges are TRUNCATE, REFERENCES, TRIGGER and MAINTAIN; do not discard these when assessing exact restoration. Their origin/default-privilege configuration was not inspected. This is not evidence of browser authorization bypass or a reason to change grants outside the requested reversal.
- Exactly `public.acknowledge_update(text)` and `public.get_update_acknowledgement()` are present for the inspected names. Both are owned by postgres, security-definer, empty search_path, with ACL `{postgres=X/postgres,authenticated=X/postgres}`. Supplied definitions match the preserved original feature bodies: current stored approval checks and monotonic atomic version upsert.
- Tracked dependents are only the table's own row type, TOAST table and expected constraints. No external view/reference dependency was reported by this query. Scanning other routine bodies found no textual references. This does not exhaust dynamic SQL or external client dependencies, and catalog state must remain stable through recovery.
- `supabase_migrations.schema_migrations` resolves to NULL. No migration history was registered at this capture point. No history repair/removal is needed for this observed manual application; do not manufacture history while reversing the feature.

## Subsequent owner confirmation

The owner ran the requested exact-count SELECT and reported **1 acknowledgement row**. The owner also confirmed that the notification frontend ran only locally and was not deployed to the working site. These confirmations are owner evidence, not independent live API/browser verification. The one account-linked preference must be privately exported, not posted in chat or committed to Git.

A separate GPT-6.2 Sol Medium reviewer independently checked the migration and privilege interpretation. It confirmed the existing service_role ACL is compatible with the original migration's limited REVOKE targets; no ACL change is justified for this reversal. It also verified no references to either notification RPC in `src` at local published tags v0.1.0, v0.1.1, v0.2.0 and v0.2.1. The architect separately read the v0.2.1 route source and resolved its commit to `a902f160aed1d74421a020d0eef15b1dd046315c`. A read-only web attempt to fetch the documented production `/version.json` failed as inaccessible through that tool, so no active serving revision was independently established. The owner's explicit nondeployment confirmation remains the client-use evidence.

## Remaining gates

- Stop local feature clients/writes and retain that state through the export/recovery window. Preserve later unrelated production writes; do not restore the whole database to the feature's application time.
- Create private logical backup files, explicitly verify the acknowledgement row is covered, and capture the observed feature ACL/definitions. Record recoverability in an isolated target before deleting the row/table.
- A full baseline needs a broader Auth/profile/default-grant/trigger/schema inventory; this targeted query is not that baseline. Application-owned Auth triggers require separate capture beyond default public schema export.
- Before final deletion, confirm column ACLs and custom table triggers from the private schema export or a supplemental catalog query; the original JSON did not directly report column ACLs. Table constraints/dependency listings are not a complete privilege manifest.
- The tested rollback SQL remains unchanged: SHA-256 `b0750d540da2d4beb4309527d4cc32bf22cfe85f363c0125957db105755954c6`. Owner isolated Red/Green is confirmed; actual production rollback and post-checks are unexecuted.

See [read-only inspection query](../operations/update-notification-catalog-inspection.md), [backup commands](../operations/supabase-backup-preparation.md) and [recovery runbook](../operations/update-notification-recovery.md).

Privilege code meanings were checked against [PostgreSQL 17 privileges](https://www.postgresql.org/docs/17/ddl-priv.html). This record contains schema metadata only, with no account UUIDs, acknowledgement values or credentials.
