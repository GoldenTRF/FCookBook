# Supabase environment preparation evidence

Date: 2026-12-06. Status: owner-confirmed isolated SQL Red/Green; remote inspection, backup and recovery pending.

## Preservation and branch

Observed initial branch: `feat/19-add-update-notif`, HEAD `a902f160aed1d74421a020d0eef15b1dd046315c`, matching local `master`. Ten modified tracked files and fourteen new files were preserved by owner-authorized `git stash push --include-untracked`. The stash report contains 24 files, 1415 insertions and 2 deletions. Object: `1d04dbfe92565ab458a820b473a6d8d4efab5e7b`. The original feature branch is retained. Ignored local environment/configuration was not read or stashed.

The first sandboxed Git write failed without changing the worktree; the approved escalation succeeded. `git status --short --branch` then showed a clean feature worktree. The owner-authorized task branch `chore/supabase-environments` was created from local `master`; its first sandboxed attempt was denied and the approved escalation succeeded. No commit, push or history rewrite occurred. All subsequent local edits are on the task branch.

## Owner evidence and connection

The owner named project `yzjuwjcurtxiqhfdmfsk` and confirmed manual SQL Editor application of issue #19's migration. No fresh catalog/history state is inferred. Supabase integration discovery found an available unconnected provider and a connection was suggested using the plugin-management skill. No Supabase tools or connection have yet been confirmed. No credential values or user rows were retrieved.

## Test preparation and independent review

A separate GPT-6.2 Sol Medium developer owns only `tests/supabase-recovery/`. Its package contains the exact stashed migration fixture, an isolated PostgreSQL integration file and owner instructions. The architect independently read all code and the fixture prerequisites. The test reuses the existing container name/label/network/running-state guard and hard-coded disposable `recipes_test` database; it accepts no hosted connection URL. Each scenario resets only that admitted disposable database. Tests use synthetic Auth/profile rows, not production data.

The baseline case exercises allowed/denied RPC behavior. The success case checks exact feature-object removal and full remaining dump equality. The unexpected-view case requires a dependency error and complete post-error dump equality, covering atomicity if earlier drops already executed. Missing rollback SQL deliberately leaves the migrated database unchanged, reaching missing-behavior assertions rather than a missing-file/import error. Full dump comparison omits only pg_dump's generated restricted-mode key.

The owner ran the requested Red package and reported `1 PASS, 2 FAILED`. In a separate reply the owner explicitly confirmed both expected missing-behavior causes: `update acknowledgement table still exists` and `rollback must reject the unexpected dependent view` (missing expected exception). This establishes owner-confirmed executable Red, not infrastructure failure. Full raw logs were not supplied. The actual command was the requested `RECOVERY_TEST_CONTAINER=fcookbook-recipes-test-recovery node --test tests/supabase-recovery/update-rollback.integration.mjs` from the repository root, after the documented owner Docker setup.

Only after confirmation was the developer authorized to implement the minimal rollback SQL. Tests are frozen. The architect independently reviews that file and the owner runs Green before remote use. Live definition/dependency/history/backup checks remain separate from these synthetic tests.

## Rollback implementation and Green gate

The developer subsequently added only `docs/operations/sql/rollback-update-acknowledgements.sql`. The architect read its actual contents and verified SHA-256 `b0750d540da2d4beb4309527d4cc32bf22cfe85f363c0125957db105755954c6`. It uses one transaction, local 3-second lock/15-second statement timeouts, exact schema-qualified function signatures (including `pg_catalog.text`), dependency-restricted drops and commit. It has no cascade/reset/history operations or partial-state suppression. The synthetic dependency case should observe transaction rollback after an earlier function drop. Runtime correctness remains pending the owner Green command, which is the same package as Red and should report three passes.

The owner subsequently replied `подтверждаю GREEN` to the requested same-package execution. This is owner-confirmed Green for the three-case package; full output and explicit passed counts were not supplied. It is not an agent SQL execution or live Supabase verification.

After Green, developer and architect refactor assessment found no helpers, duplicate operations or new persistent objects to simplify. No further edits are warranted; SQL and tests remain unchanged. Timeouts bound each statement/lock wait, not the total transaction lifetime. A real competing-lock timeout is not separately tested. Remote preflight and write suspension remain required because the script does not independently validate project identity, schema equivalence or backup state. The populated successful test preserves data existing before #19; preserving subsequent unrelated live writes remains a production verification requirement.

The owner chose to connect Supabase and will report readiness. The owner also confirmed there is no backup and requested instructions. Remote execution is blocked on current catalog/history, deployed-client compatibility and private backup/restore evidence; [backup preparation](../operations/supabase-backup-preparation.md) records the next steps. No production mutation has been attempted.

## CLI 3.5.0 and MCP follow-up

The owner reported CLI `3.5.0`, Free plan/no hosted backup points, and completed Supabase MCP authentication. The architect confirmed an enabled user-configured `supabase` endpoint using only sanitized server metadata. The current environment still has no Supabase tools, and the exact server resource lookup returned `unknown MCP server 'supabase' for the selected environment`. The owner chose to restart Codex and resume the same task. No OAuth token/secret store or newly created `supabase/.temp/` files were read, changed or staged. The ChatGPT Supabase plugin directory still reports its separate app uninstalled; that does not disprove the user-configured MCP's authentication.

The cached npm package version is independently confirmed as 3.5.0. The existing binary's `db dump --help` succeeded after owner-approved escalation because even help writes local telemetry settings outside the sandbox. Two initial sandboxed help reads failed on that write; neither executed database operations. The actual CLI flags were inspected, and [owner-only logical export commands](../operations/supabase-backup-preparation.md) were documented without installing dependencies or starting Docker/dumps. Direct URL targeting is explicit; subsequent Auth/history capture and restore verification still depend on catalog evidence. No new behavioral code/configuration or tests were changed in this follow-up.

The owner then confirmed restarting Codex. A fresh tool discovery still exposed no Supabase tools; a repeated server-specific lookup still returned `unknown MCP server 'supabase' for the selected environment`. Rather than requesting another restart, the architect prepared [one read-only catalog SELECT](../operations/update-notification-catalog-inspection.md) for owner SQL Editor execution in the identified project. It returns metadata/definitions/dependencies as one JSON result and does not select account records or execute DDL. This is investigation documentation; remote execution/result is pending. Production recovery is still unexecuted.

## Owner-supplied catalog result

The owner subsequently supplied the inspection JSON and an exact row count/client-use confirmation. [Detailed reviewed evidence](update-notification-live-catalog-2026-12-06.md) records PostgreSQL 17.12, the expected feature table/functions, actual ACLs including service_role's remaining table privileges, absent migration history, only internal/automatic reported dependencies, no other matching routine bodies, one acknowledgement row and no deployed feature frontend. No rollback-script/test edits are needed from these findings. Private export, restoration verification, actual rollback and broader baseline inventory remain pending. No agent database write occurred.

## Lightweight checks

- Developer reported `node --check tests/supabase-recovery/update-rollback.integration.mjs` passed; architect independently repeated it successfully.
- Developer reported byte equality of the SQL fixture and stash source; the architect independently compared their bytes and SHA-256 using a lightweight Python check. Match confirmed: `e05f8c2dd320e8c4223a4d0281a6013160a82b765330a5c2a6c0015280c65994`.
- `git diff --check` passed during preparation. This command covers tracked changes; the architect also read the new files and checked them for trailing whitespace with a lightweight Python check, which passed.
- No Docker, package install, full suite, lint/build, hosted workflow, backup or remote SQL process was started. No production migration automation was enabled.

See [task and acceptance criteria](../history/supabase-environments-task.md), [recovery runbook](../operations/update-notification-recovery.md) and [exact owner test commands](../../tests/supabase-recovery/README.md). Full regression `npm test`, `npm run lint`, `npm run build` remains owner-only and unexecuted. The bounded SQL rollback cycle is owner-confirmed Red/Green with a completed refactor assessment; full project/remote production verification remains incomplete.
