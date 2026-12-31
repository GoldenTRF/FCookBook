---
name: release
description: Prepare and ship an FCookBook version - release checks from up-to-date master (tests, code style, data and memory leaks, technical debt for the version, security), a findings report, immediate fixes of critical problems, next-version issues for the rest, then the user News entry (release-news), the Release PR merge on the owner's go, and the deployment check. Use when the owner asks to release, prepare or check a version.
---

# Release a version

Owner-approved 2026-12-31. Authority: `AGENTS.md`, [release process](../../../docs/release-process.md), [ADR 0004](../../../docs/decisions/0004-release-driven-delivery.md), [ADR 0005](../../../docs/decisions/0005-exact-candidate-publication.md), [ADR 0013](../../../docs/decisions/0013-user-facing-news-and-release-gate.md). The architect runs this skill and delegates fixes to the project developers. Commands follow the agent execution rule: output to `logs/`, read only a summary, report every exit code, never infer a result.

## What the owner pre-authorized by starting this skill

- Running every check below, including `npm ci` from the unchanged lockfile in the release worktree and one-off scanner runs from the pinned Docker images listed in step 2.
- For a **critical** finding: commit, push and open a PR on a `fix/release-X.Y.Z-<slug>` branch without a separate «коммить и ПР». The merge still waits for owner acceptance.
- Creating next-version issues (and the next-version label, if missing) for non-critical findings.
- Merging the Release PR **only** after the owner answers «да» to «Выпускаем X.Y.Z?» (step 6). Nothing else is merged, published or deployed by this skill.

Not authorized: changing dependencies (`npm audit fix`, upgrades), repository settings, secrets, remote database writes, migration repair, rollback, force pushes. A finding that needs one of these is reported to the owner with the exact action.

## 0. Prepare

1. `git fetch origin --tags`. Version: `git show origin/release-please--branches--master--components--f-cookbook:.release-please-manifest.json`; Release PR: `gh pr list --label "autorelease: pending" --state open`. No Release PR → ask the owner for the version and stop. Last release: `git describe --tags --abbrev=0 origin/master`.
2. Ask the owner, once, whether the release contents are final. List open PRs (`gh pr list --state open`) and the open issues with the version label (`gh issue list --label <label> --state open`); the label spelling varies (`v0.5.0`, `v.0.6.0`), so match it with `gh label list`. Unfinished items are moved to the next version or finished first; the owner decides.
3. Create a fresh worktree from `origin/master`: `git worktree add ../FCookBook-release-X.Y.Z -b release/check-X.Y.Z origin/master`. Record the exact SHA; every check runs on it. A later merge to master (a fix, the News entry) means the gate in step 1 runs again on the new SHA before the Release PR merge.
4. In the worktree: `npm ci` (lockfile unchanged; installs nothing new), then `mkdir -p logs`.

## 1. Tests and code style (from the recorded master SHA)

| Check | Command |
| --- | --- |
| Master CI on the SHA | `gh run list --branch master --workflow ci.yml --limit 5 --json headSha,conclusion,status` — the recorded SHA must have `success` |
| Unit and component tests, strict test types | `npm test > logs/test.log 2>&1; echo "exit $?"` |
| Lint | `npm run lint > logs/lint.log 2>&1; echo "exit $?"` — also count warnings |
| Build and app types | `npm run build > logs/build.log 2>&1; echo "exit $?"` — note bundle sizes against TD-03 |
| Whitespace | `git diff --check origin/<last-tag> HEAD` |
| Database suites (isolated PostgreSQL, `--network none`) | `node tests/recipes-db/run-all.mjs --container fcookbook-recipes-test-baseline > logs/db.log 2>&1; echo "exit $?"` (setup in [supabase-local-replay](../../../docs/operations/supabase-local-replay.md)); remove the container afterwards |
| Leftovers in code | `grep -rnE "TODO|FIXME|XXX|console\.(log|debug)|debugger|\.only\(|\.skip\(" src tests --include='*.ts' --include='*.tsx'` — each `TODO(#n)` is checked against its issue in step 3 |

A known timeout flake under load (ciWorkflows/prTitle tests) is rerun in isolation once; a second failure is a finding.

## 2. Security

Run all of these; a check that cannot run is reported as **not executed** with the reason, never skipped silently.

- **Dependencies:** `npm audit --omit=dev --json > logs/audit-prod.json` and `npm audit --json > logs/audit-all.json` (no fix). Then OSV: `docker run --rm -v "$PWD:/src:ro" ghcr.io/google/osv-scanner:v2.2.4 scan source --lockfile=/src/package-lock.json > logs/osv.log 2>&1`. Compare with TD-02.
- **Secrets in git history:** `docker run --rm -v "$PWD:/repo:ro" zricethezav/gitleaks:v8.28.0 git /repo --redact --no-banner > logs/gitleaks.log 2>&1`. Read findings only in redacted form; never print a secret value in chat, issues or logs.
- **Static analysis:** `docker run --rm -v "$PWD:/src:ro" -w /src semgrep/semgrep:1.140.0 semgrep scan --metrics=off --config p/typescript --config p/react --config p/secrets --config p/github-actions --exclude node_modules --exclude dist > logs/semgrep.log 2>&1`. Triage each result; false positives are listed with one-line reasons.
- **Built bundle:** in `dist/`, no `.map` files and no `sourceMappingURL`; `grep -rlE "service_role|sb_secret_|SERVICE_ROLE|BEGIN (RSA |EC )?PRIVATE KEY" dist`; every JWT-like string decoded must not carry `role: service_role`; only `VITE_`-prefixed variables are read by `src` (`grep -rn "import.meta.env" src`). The publishable key is public by design.
- **GitHub alerts:** `gh api repos/GoldenTRF/FCookBook/dependabot/alerts --paginate -q '[.[]|select(.state=="open")]|length'` and the same for `secret-scanning/alerts` and `code-scanning/alerts`. If the API refuses (feature disabled or missing token scope), ask the owner to enable Dependabot alerts and secret scanning in the repository settings or to run `gh auth refresh -h github.com -s security_events`, and report the check as not executed until then.
- **Database authorization** (in the container from step 1, after `run-all.mjs`; first confirm the newest migration's objects exist): tables in `public` without RLS; `SECURITY DEFINER` functions without `search_path` set; functions executable by `anon` or `PUBLIC`; table or sequence grants to `anon`; storage policies. Example:
  ```sql
  SELECT 'no RLS: '||c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity
  UNION ALL SELECT 'definer without search_path: '||p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosecdef AND NOT EXISTS (SELECT FROM unnest(coalesce(p.proconfig,'{}')) c WHERE c LIKE 'search_path=%')
  UNION ALL SELECT 'anon can execute: '||p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND has_function_privilege('anon', p.oid, 'EXECUTE')
  UNION ALL SELECT 'anon table grant: '||table_name||' '||privilege_type FROM information_schema.role_table_grants WHERE grantee='anon' AND table_schema='public';
  ```
  Every hit is either intended (cite the ADR) or a finding.
- **Workflows:** no `pull_request_target`; `permissions` minimal per job; third-party actions pinned to full SHAs; secrets never echoed or passed to PR-triggered jobs.
- **Independent review:** one `code-reviewer` run, `code-review-protocol` skill, scoped to `git diff <last-tag>..<SHA>` plus the authorization surface it touches (migrations, `src/services`, `src/contexts`, routes and guards, Edge Functions). Brief: authorization and RLS regressions, data exposure, injection (markdown rendering, URLs, `dangerouslySetInnerHTML`), and the leak audit of step 3.

Pinned images: update a tag deliberately (check that it exists with `docker manifest inspect <image:tag>`, record the change here with owner approval), never use `latest`.

## 3. Data leaks, memory leaks, technical debt

- **Data leaks** (code audit, part of the `code-reviewer` brief): what `localStorage`/`sessionStorage` hold (drafts, tokens) and whether they are cleared on logout; personal data in logs, error messages, toasts or URLs; responses that select more columns than the UI needs; other users' data reachable through RPC results or embeds; snapshot and photo copies (ADR 0024) readable by the right users only.
- **Memory leaks** (code audit only, owner decision 2026-12-31): effects without cleanup for subscriptions (`onAuthStateChange`, Realtime), timers, event listeners, `ResizeObserver`/`IntersectionObserver`, `AbortController` on unmount, `URL.createObjectURL` without `revokeObjectURL`, module-level caches or maps that grow without bound, state updates after unmount. Review the changed files since the last tag first, then the long-lived shells (`AppShell`, providers, layouts).
- **Technical debt for the version:** P0 and P1 rows of [technical-debt.md](../../../docs/technical-debt.md) ("resolve or explicitly assess before the intended production release"): each is resolved, explicitly reassessed with the owner, or a blocker; open issues labelled for this version or `critical`; `TODO(#n)` in code whose issue is closed (stale) or still open for this version; docs that claim "until #n" for a closed issue. Update the debt table's header date and rows that changed.

## 4. Report to the owner (Russian)

One message:

- Version, recorded SHA, Release PR number.
- A table: check → command → exit code / result (passed, findings, not executed and why).
- Findings, each classified:
  - **Critical** (blocks the release): failing gate or DB suite; exploitable vulnerability in shipped code or a production dependency; secret in the repository or bundle; data of one user readable or writable by another, or by anonymous callers; authorization bypass; data loss; a broken core flow (login, registration, approval, create/edit/view a recipe); an unresolved P0/P1 debt row the owner has not reassessed.
  - **Non-critical:** everything else worth doing (dev-only audit advisories, hardening, style, performance, minor UI defects, stale docs).
- What happens next for each (fix now / issue for the next version / no action, with reason).

## 5. Act on findings

- **Critical — fix now, no issue.** Per finding: branch `fix/release-X.Y.Z-<slug>` from `origin/master` in its own worktree; tier per `AGENTS.md` (take the higher one when in doubt); brief the owning developer (`architect-workflow`), TDD with a Red that reproduces the finding; `code-reviewer` on the fix; commit, push, PR (`fix(<section>): …`, validated with `scripts/validate-pr-title.mjs`, body says it is a release blocker for X.Y.Z). Ask the owner to accept and merge; then rerun the affected checks on the new master SHA and the full step 1 gate once after the last fix. A leaked secret also needs the owner to rotate it: say so first, before any code change. A finding whose fix needs an unauthorized action (see the top) goes to the owner with the exact action.
- **Non-critical — issue for the next version.** Next version = the next minor after X.Y.Z unless the owner says otherwise; label in the newest spelling (`v.0.7.0` after `v.0.6.0`), created with `gh label create` if missing, plus `bug`/`improvement`/`enhancement` as fits. One issue per finding (group trivially related ones): evidence (file:line, command, advisory id), impact, suggested fix, tier. List the new issues in the report.

## 6. Ship

Only when no critical finding is open and the step 1 gate passed on the current master SHA.

1. Ask: «Релиз X.Y.Z готов. Запустить подготовку новостей для пользователей (release-news)? Можете дать комментарии по формулировкам.» Wait for the answer and the owner's comments.
2. Run the [release-news](../release-news/SKILL.md) skill with those comments. Its PR (`docs(news): add X.Y.Z notes`) follows that skill's rules, including its own commit authorization.
3. After the News PR is merged, Release Please refreshes the Release PR. Check its CI (`gh pr checks <n>`). Runs created by the bot may wait for approval: ask the owner to approve them in GitHub; never merge a red or unfinished Release PR (TD-14).
4. Ask: «Выпускаем X.Y.Z?» Only on «да»: `gh pr merge <n> --squash` (the method used for every Release PR so far).
5. Follow the release: `gh run list --workflow release.yml` then `deploy.yml`, wait with `gh run watch <id> --exit-status` (summary only). Then confirm the production metadata: the `version.json` of the production URL (repository variable `PRODUCTION_URL`) shows X.Y.Z and the released SHA. A deployment failure: report and follow «Retry and rollback» in the release process; no retry without the owner.
6. Close out: `git describe --tags` shows `vX.Y.Z`; close the version's finished issues after the owner confirms; update the version-label memory if the default label for new issues changes; remove the release worktrees; report to the owner (version, tag, deployment result, new issues, debt changes, checks not executed).
