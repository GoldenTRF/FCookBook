# Supabase backup preparation

Date: 2026-12-06. Status: the owner confirmed Supabase Free, no hosted backups, and CLI 3.5.0. No export, backup, restore, package installation or remote database inspection has been performed by agents. Project: `yzjuwjcurtxiqhfdmfsk`. Local logical export remains available without hosted backup features.

## Confirmed connection and CLI evidence

The owner reports MCP configuration and completed authentication. The user-level Codex configuration contains an enabled `supabase` server at `mcp.supabase.com/mcp`. Only its nonsecret server identity/scope settings were inspected; credentials were not read. This active task still has no Supabase tools, and a server-specific resource lookup returned `unknown MCP server 'supabase' for the selected environment`. The owner chose to restart Codex and continue this same task. This is a session-availability limitation, not evidence that OAuth failed. Recheck tools after restart before falling back to manual catalog queries.

The exact npm package `supabase` 3.5.0 is present in the owner's npm execution cache. The architect read its package metadata and inspected `db dump --help` using the existing binary. The sandboxed help attempted to write local telemetry settings and failed; an owner-approved escalation of the same help succeeded. No database command was executed. Verified flags: `--remote[=<ref|branch|url>]`, `--file`, `--schema`, `--role-only`, `--data-only`, `--use-copy`, `--exclude`, `--dry-run`. Dump defaults to a local target, so every remote export below supplies an explicit URL. Avoid implicit cached project links.

## Immediate owner steps

1. Read-only feature catalog inspection is now complete through owner SQL Editor evidence: PostgreSQL 17.12, expected feature objects, no history relation, one preference row. The owner confirmed no feature frontend deployment. Stop local feature clients before the backup/reversal. The restarted task still has no Supabase tools; another restart is not a prerequisite to the private export. Do not send credentials or a password-bearing database URL in chat.
2. Hosted backup availability is already answered: the owner has Free and no backup points. Do not repeat the Dashboard check or enable a paid feature as an implicit task step. Use a private logical export.
3. Identify a private backup directory outside the repository and any shared/synced folder. The owner creates this directory; backup files containing Auth data must not be uploaded to chat or staged in Git.
4. CLI discovery is complete: use `npx --yes supabase@3.5.0` for this preparation. No further unpinned discovery command is needed. This execution may resolve/download packages in npm's cache and belongs to the owner; it does not add a project dependency or install global Node tools. The eventual project-wide CLI pin still needs local stack compatibility verification.

The agent environment has Docker but no `supabase`, `psql` or `pg_dump` executable in PATH; the confirmed cached CLI can still be invoked through pinned npm execution. No toolchain was installed by agents. Prefer the existing owner-managed Docker/Node setup over global changes.

## Export plan after catalog inspection

Obtain the direct or Session pooler connection details from the project's Connect panel. The Session pooler is the documented alternative when direct IPv6 access is unavailable; do not select transaction mode for this procedure. Keep the existing database password private. A password reset changes operational credentials and is not part of backup preparation without a separate owner decision.

Use the verified pinned CLI's database dump mechanism to produce separate role, application schema and data files in the private directory, following the official backup/restore guide. Exact flags are selected against that version's help, not copied between CLI versions. Supply credentials through a private owner-only mechanism and avoid literal password-bearing commands in shell history or logs. Do not run a dump through the test container with `--network none` or try to reuse its synthetic database as a source backup.

### Owner command template for CLI 3.5.0

These commands are prepared, not executed. The targeted feature catalog/source identity is owner-confirmed. Run them during a no-write export window: close local feature clients and ensure no application/SQL data or schema changes occur during the separate exports. Working directory: `/Users/dpankov/Projects/Personal/FCookBook`; shell: zsh. Docker Desktop must be running; the CLI runs pg_dump in a container and may need an image download. AGENTS.md assigns this resource-intensive process to the owner.

Open the project's Connect panel and obtain a direct or Session pooler PostgreSQL URL for `yzjuwjcurtxiqhfdmfsk`. Insert the existing password locally, URL-encoded if it contains special characters. The hidden input below keeps the actual URL out of shell history; do not enable shell tracing/debug output or return its value in chat. Explicit URL targeting avoids the passwordless project-ref path that can provision a temporary database login.

Create a new private destination and enter the URL locally:

```zsh
umask 077
FCOOKBOOK_BACKUP_DIR="$(mktemp -d "$HOME/FCookBook-backup-XXXXXX")"
read -r -s 'FCOOKBOOK_BACKUP_DB_URL?Paste the private database URL: '
printf '\n'
```

Run exports one at a time, proceeding only after each succeeds:

```zsh
npx --yes supabase@3.5.0 db dump --remote="$FCOOKBOOK_BACKUP_DB_URL" --role-only --file "$FCOOKBOOK_BACKUP_DIR/roles.sql"
npx --yes supabase@3.5.0 db dump --remote="$FCOOKBOOK_BACKUP_DB_URL" --file "$FCOOKBOOK_BACKUP_DIR/schema.sql"
npx --yes supabase@3.5.0 db dump --remote="$FCOOKBOOK_BACKUP_DB_URL" --data-only --use-copy --exclude storage.buckets_vectors,storage.vector_indexes --file "$FCOOKBOOK_BACKUP_DIR/data.sql"
```

Purpose: preserve roles, application schema and data using the documented Supabase export layout. Expected: each command exits zero and writes its designated private file. Stop on errors rather than ignoring privilege or missing-schema failures. Do not upload these files. These three files are not yet a verified complete recovery set: custom Auth objects and any existing migration history must be captured separately after inventory, and data coverage/consistency must be checked before declaring a backup complete.

After exporting, remove the URL variable from the current shell and produce private integrity metadata:

```zsh
unset FCOOKBOOK_BACKUP_DB_URL
shasum -a 256 "$FCOOKBOOK_BACKUP_DIR/roles.sql" "$FCOOKBOOK_BACKUP_DIR/schema.sql" "$FCOOKBOOK_BACKUP_DIR/data.sql" > "$FCOOKBOOK_BACKUP_DIR/SHA256SUMS"
```

The `FCOOKBOOK_BACKUP_DIR` variable retains the local path for subsequent verification; do not close the terminal before recording that path privately. Command success/file hashes prove export integrity, not restoration correctness. Database data does not change because of these dump commands, but the process can consume resources. No reset, pull, migration registration, password reset or hosted restore belongs in this command sequence.

For the immediate #19 reversal, retain its exact original SQL plus all existing acknowledgement rows and the inspected original grants/definitions. Pause feature writes before the export and keep them paused through reversal verification. For complete database recovery, capture all required application/Auth data consistently: separate dump commands can take different snapshots, so use a coordinated no-write window or a verified shared-snapshot procedure. Check whether migration history exists and retain it separately without modifying it.

Custom registration triggers/functions on managed Auth objects require explicit capture. Supabase's tailored logical schema dump is not a complete copy of all managed schemas or dashboard settings. The project backup checklist also includes Auth configuration, Edge Functions/secrets inventory (not secret values in Git), extension requirements and Storage files if present. Storage files are not included merely because their metadata is in a database dump. Inspect Vault/encryption use before promising portable restoration; do not retrieve encryption keys into chat.

## Verification before destructive recovery

- A successful dump exit and nonempty files do not alone prove recoverability. Retain private checksums and backup time/target/version metadata; inspect errors locally without sharing credentials/data.
- Restore the relevant schema and data to an explicitly isolated target. Never run restore/reset against the existing project. A full managed Supabase recovery needs a compatible isolated Supabase environment and the separately captured settings; a synthetic PostgreSQL test is insufficient evidence for real Auth recovery.
- Compare object definitions, row counts and required relationships/authorization. Verify the acknowledgement export can be restored with its original user IDs in the isolated environment; do not create or change production identities for this test.
- Report only backup completion, restore result and nonsecret evidence. Keep the actual backup and its encryption/password details private.

The primary dump flags are verified against CLI 3.5.0 help. Extra application-owned Auth/history capture and exact restore commands remain pending the real catalog and isolated-target plan. Resource creation, costs and remote history writes require concrete owner authorization. The existing production database is not altered to create a local logical backup.

## References

Checked 2026-12-06:

- [Supabase backup and restore using CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
- [Backup availability and limitations](https://supabase.com/docs/guides/platform/backups)
- [Issue #19 reversal prerequisites](update-notification-recovery.md)
- [Environment implementation task](../history/supabase-environments-task.md)
