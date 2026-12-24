# GitHub and Cloudflare activation

Date: 2026-12-04. Status: hosted CI and the initial release proposal passed; first publication is blocked by empty GitHub workflow-run PR associations. Release/deployment acceptance remains incomplete. [Release process](../release-process.md) owns delivery policy; this document is the account setup and cutover checklist.

Recovery update: the owner reports green checks for the association/controller fix and supplied a new Release run `47314523252`. Its trusted controller checkout succeeded, but publication now fails with generic `GitHub API request failed (403).` for candidate `785cea7b9604fd6a4b04c20af12edd8fcd68ddb1`. The denied endpoint and whether any tag/release write already succeeded are not established by this log. Inspect actual publish-job token permissions and existing tag/release state before retrying; do not infer missing credentials or increase permissions from HTTP status alone.

Subsequent owner screenshots establish that `v0.1.0` is published by github-actions at `785cea7`, with only the two generated source archives and no retained deployment artifact. The job token had Actions read, Contents write, Issues write, Metadata read and PullRequests read. The owner confirmed automation is disabled again. Given the observed publication and publisher sequence, the remaining failing operations are adding `autorelease: tagged` or removing `autorelease: pending` on PR #2; their exact denied method/route still needs diagnostic evidence. Preserve the published release and tag. No deployment success is established.

The next diagnostic run `47336649159` identified the denied call: `POST /issues/2/labels` returned 403. The local recovery change grants `pull-requests: write` to the publish job so it can update the merged Release PR labels; the select job remains read-only. No token replacement or repository-wide default permission expansion is introduced. This is a targeted recovery for the observed PR-label denial, not a locally proven live authorization fix. Keep automation disabled during fix integration, accept PR/master CI, then start a new manual Release run from corrected master. Existing matching release/tag must be reused; do not delete or republish them.

The owner subsequently supplied run `47337900974`: publication and next-release proposal succeeded; deployment selection/verification passed, but the deploy job failed with `Release smoke failed: metadata status, content type or cache headers.` A short independent public GET at `2026-12-04T12:54:23Z` then returned HTTP 200, `Content-Type: application/json; charset=utf-8`, `Cache-Control: no-store`, and metadata version `0.1.0`, commit `785cea7b9604fd6a4b04c20af12edd8fcd68ddb1`, builtAt `2026-12-04T12:53:29.465Z`. This establishes that release metadata is now served, but not full artifact/route verification or a recorded Cloudflare version ID. Delayed serving propagation is a hypothesis, not a proven cause of the earlier response. The next owner action is manual **Deploy release** on master with tag `v0.1.0`, reusing the retained artifact and the existing-state recovery path; no new release is needed.

The owner confirmed the manual `v0.1.0` retry succeeded and accepted the updated site. The subsequent `v0.1.1` release (PR #6, commit `1fd2844da889ac779d420617de0310e960c34bb2`) again published successfully but failed its immediate smoke check with `metadata does not identify the retained artifact`. Independent public GET at `2026-12-04T13:09:58Z` returned HTTP 200 JSON/no-store for `0.1.1` and that exact commit, builtAt `2026-12-04T13:09:00.969Z`. Thus correct metadata is served after the failed check; delayed serving remains the working hypothesis. Final byte/route verification and the deployment record for `v0.1.1` still require the owner-run manual retry. A bounded verification-wait fix is being prepared to address repeated immediate-check failures without rebuilding or redeploying.

## Confirmed choices and access

- The owner confirmed Release immutability is disabled (owner-reported; not an authenticated API inspection).
- The owner chose an intermediate **v0.1.0** to exercise delivery before the usable v1.0.0 product milestone.
- Production uses **Cloudflare Workers**. On 2026-12-04, the owner reported disabling the legacy automatic Git deployment before source integration. The preserved active version identifier is `ee7b853e-1b4b-4e10-9dee-9e2061eefd96` (owner-reported; not independently inspected).
- The target is automatic deployment after an explicitly published release, with manual retry of that release if deployment fails.
- Release Please prepares PR/changelog/version changes; the owner approved a separate exact-SHA publication step because the upstream action does not restrict publication to an expected candidate SHA.
- Before 1.0.0, fix/perf increments patch and feature/breaking changes increment minor. The owner explicitly approved this policy; the usable 1.0.0 transition is a separate product-readiness decision.
- The owner reported these former automatic Builds settings: repository `GoldenTRF/FCookBook`, production branch `master`, root `/`, build `npm run build`, deploy `npx wrangler deploy`; public origin `https://fcookbook.loldani34.workers.dev`. Preview triggers, Node selection, deployed commit and in-flight build state remain uninspected.
- The owner reported adding the requested GitHub Actions credentials/variables and configuring Actions permissions. PR #1 and master CI passed. The owner enabled release automation and approved bot PR #2 CI before merging its `0.1.0` proposal. The first publication failed before tag/release creation with `Successful actual-head CI is required.`
- Owner-supplied GitHub API diagnostics show CI run `47310440750` succeeded for exact PR head `65e37163ec12d5071a1afa2e6b16470f1a898e81`, workflow `.github/workflows/ci.yml`, event `pull_request`, repository `GoldenTRF/FCookBook`, but `pull_requests` is empty. Hosted evidence must not be confused with the mock fixtures that originally assumed a populated association.
- The owner subsequently confirmed setting `RELEASE_AUTOMATION_ENABLED=false` while the recovery fix is prepared. Keep it disabled through the fix PR and master CI; a later manual Release run must use the corrected master workflow/controller and retain the original merged `0.1.0` candidate SHA.
- Read-only `git ls-remote --heads --tags origin` on 2026-12-04 found only master at `cfa882a0c56dfedd7e520198947d1949422dfd4c`, with no tags. This does not inventory GitHub draft releases or account settings.
- GitHub Free/private is the established account constraint. Do not rely on paid branch or environment protections.
- The GitHub integration was offered but has not been confirmed connected. The local `gh` executable is unavailable. No authenticated Cloudflare integration was found; a read-only local `wrangler whoami` also reported unauthenticated. No login or temporary preview account was created.

The owner integrated the application and workflows through PR #1, then merged Release Please PR #2. A local checkout may still precede those squash merges: update it safely before preparing another PR, preserving any working changes. Do not assume the local branch is based on current hosted master.

Read-only public GETs on 2026-12-04 confirmed the root and `/login` return HTTP 200 HTML. The root has title `f-cookbook` and script `/assets/index-C-m_34Mz.js`. `/version.json` also returns HTTP 200 **HTML**, with `Cache-Control: public, max-age=0, must-revalidate`; it is SPA fallback, not release metadata. No login or Supabase request was made. This establishes a legacy serving baseline, not its commit identity or live authentication acceptance.

## Inventory before any push

In Cloudflare, open **Workers & Pages → fcookbook → Settings → Build(s)**. Record the connected repository, production branch, preview triggers, root directory, build/deploy commands, Node override, names of build variables, currently serving URL, deployed revision and deployment/version ID. Record secret **names only**. Do not copy token or secret values into chat, Git, documentation or logs.

Build triggers and commands are Cloudflare account settings; they are not controlled by `wrangler.json`. The existing Worker config names `fcookbook`, serves `dist`, and enables SPA fallback and the workers.dev URL. Confirm that the dashboard points to this same Worker before planning changes.

In GitHub, inspect **GoldenTRF/FCookBook → Settings → Actions → General**, merge options, existing workflow runs, releases (including drafts), tags and the immutable-release setting. Confirm the account's available Actions allowance without enabling paid usage. An empty Git tag inventory does not prove an empty release inventory.

The initial implementation attaches its retained artifact and deployment record after publication, so it requires mutable releases. GitHub immutable releases prohibit adding assets after publication. If immutability is enabled, stop activation and adapt the pipeline to draft → attach assets → publish; do not silently disable the account setting or widen token permissions. The default workflow token cannot inspect the administration-only immutability settings endpoint, so this is an owner inventory item.

## GitHub settings to review

1. Enable Actions and permit the exact pinned official actions used by the reviewed workflows. Local reusable workflows also need to be permitted.
2. Keep the default workflow token restricted to read access. Individual trusted release/deploy jobs request their necessary write permissions explicitly.
3. For Release Please with `GITHUB_TOKEN`, enable **Allow GitHub Actions to create and approve pull requests**. The workflow must not approve or merge its own PR. Owner review and merge remain separate actions.
4. Prefer squash merging with the PR title as the squash commit subject. Ensure it matches the latest validated Conventional title. Do not rewrite existing history.
5. On the Free private repository, review green checks before merging as an owner procedure. These settings do not provide an enforced protected-branch approval gate.

GitHub documents that PRs created or updated using `GITHUB_TOKEN` can have approval-required CI runs for opened/synchronize/reopened events. Approve the actual Release PR head's workflow and verify it before merging. Do not assume a token-created release event starts another workflow; the automatic deploy must be called directly by the publisher.

## Credentials and variables

Create a dedicated Cloudflare API token through the Cloudflare dashboard, scoped to the selected account and necessary Worker operations. Verify the reviewed permission requirements before creation. Avoid broad account-wide credentials and unrelated DNS permissions. Enter its value directly into GitHub Actions secrets.

| Location in GitHub Settings → Secrets and variables → Actions | Name | Purpose |
| --- | --- | --- |
| Secret | `CLOUDFLARE_API_TOKEN` | Authorize the deployment job |
| Variable | `CLOUDFLARE_ACCOUNT_ID` | Select the existing Cloudflare account |
| Variable | `VITE_SUPABASE_URL` | Public production backend URL, consumed at build time |
| Variable | `VITE_SUPABASE_PUBLISHABLE_KEY` | Public Supabase publishable key, consumed at build time |
| Variable | `PRODUCTION_URL` | `https://fcookbook.loldani34.workers.dev` |
| Variable | `RELEASE_AUTOMATION_ENABLED` | Activation switch; leave absent or disabled throughout preparation |

The Vite values are included in browser assets. Never substitute a Supabase secret/service-role key. Worker runtime variables do not supply Vite's build-time substitutions. CI verification uses inert public values and requires no production credentials.

## Controlled cutover

The following remote changes require concrete owner authorization; this checklist does not execute them.

1. Complete local workflow review, tests, lint/build and deployment dry-run. Review the release publication and retry contracts and their limitations. Inventory current Cloudflare settings and the serving deployment first.
2. At the agreed cutover window, disable the conflicting Cloudflare production Git build trigger for this Worker. Preserve the currently serving deployment. Inspect any in-flight builds so a late legacy build cannot overwrite a release deployment. Verify the actual dashboard control before changing it; do not delete the Worker.
3. Integrate and push the reviewed local application/workflows only after authorization and the legacy trigger impact assessment. Keep release automation disabled.
4. Exercise hosted PR, master and manual CI. Check runner/action compatibility, exact checkout SHA, bot-PR workflow approval, failed-check blocking and read-only CI permissions. Local fixtures do not establish these hosted properties.
5. Configure the reviewed credentials/variables. After acceptance of the hosted checks and publication gates, explicitly enable release automation. Enabling the variable is not itself a promise that a run is triggered; use the reviewed workflow's documented event/manual entry point.
6. Review the first Release PR: version **0.1.0**, consistent package/lock/manifest, accurate changelog, green current-head checks. Approve the exact release candidate before merging/publication.
7. Observe release publication and deployment as separate results. Check retained artifact/provenance, public version metadata, a static asset and a nested route reload. Record the tag, full SHA, artifact digest, workflow run and Cloudflare deployment/version ID.

If deployment fails after release publication, keep the release. Use the reviewed retry path for that existing tag; do not create a second release to retry deployment. A failure before retaining the original artifact may require rerunning the original automatic workflow rather than a manual artifact retry. Follow the implemented workflow's verified recovery contract.

## Acceptance and recovery limits

- The owner reported the remote preparation settings above. The agent has performed no remote mutations, Git writes, release publication or deployment.
- Local build/packaging checks do not establish Cloudflare token permissions or live routing/cache behavior.
- A known current deployment and a record of the former Builds settings must exist before cutover. Re-enabling a legacy trigger is a separate deployment policy change; assess the source revision and any queued build before doing so.
- Manual retry and intentional rollback are different operations. Rollback to an older release requires owner authorization and a separate database compatibility check. Native Cloudflare rollback/static-asset retention has not been verified for this Worker.
- Public Supabase authorization is enforced by backend Auth/RLS/grants/RPC, independent of browser publication. This work does not change the database or existing account state.

## Official references

Checked 2026-12-04:

- [Cloudflare Builds configuration and sources of truth](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
- [Managing a Worker Git integration](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/)
- [Cloudflare deployment from GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)
- [GitHub repository Actions permissions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository)
- [Token-created workflow events and bot-PR approval](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)
- [Running a workflow manually](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
- [Immutable release asset restrictions](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases)

## Independent architect verification

Two developer agents implemented the separate release and deployment scopes. The architect inspected the actual scripts, workflow permissions/dependencies, artifact boundaries and tests and requested test-backed corrections before handoff.

Executed locally during this continuation:

- Release-focused verification: 73 tests / 3 files passed.
- `npm test`: 474 tests / 25 files plus strict test TypeScript passed before the final two artifact preflight cases. This command ran before the owner reserved all full-suite runs for themselves.
- After the final artifact correction, the architect ran ONLY `vitest run tests/buildRelease.test.ts -t 'rejects (NUL path|file directory collision) corruption'`: 2 passed, 32 outside the filter. The normal tests remain unskipped in source.
- `npm run lint`, inert-value `npm run build`, `actionlint -shellcheck=` for all four workflows, `git diff --check`, and locked Wrangler `deploy --dry-run --config wrangler.json` passed. Whitespace was also checked for 106 untracked files. The existing bundle-size warning remains; ShellCheck itself is unavailable.
- Actual pinned Release Please 17.3.0 Manifest fixture execution independently confirmed seven first/subsequent/nonrelease proposals and updater outputs. This is synthetic history, not hosted repository acceptance.
- Actual local Wrangler/Miniflare serving of an isolated real build with fixture release metadata confirmed JSON/no-store, exact static bytes, nested SPA navigation and HTML fallback for missing JSON. The local server was stopped. This does not validate hosted credentials or edge behavior.

The current test rule is the agent execution rule in AGENTS.md (2026-12-09): agents may run the full regression when needed, reading only a summary. Required final command, using the project Node/npm toolchain:

```sh
npm test
```

The owner subsequently reported the full tests passed on 2026-12-04; no new execution log or count was supplied, so this is owner-reported acceptance. Hosted acceptance is still outstanding. No new full-suite agent run is authorized by historical commands in this document. The owner also reserved every lengthy/resource-intensive command for themselves: agents give its exact command and working directory and wait for the result. This includes installations, broad lint/type/build/audit checks and hosted runs, regardless of command text length. No clean dependency reinstall, fresh audit, UI/browser acceptance, live backend authorization test, hosted Actions execution or actual deployment was performed by this continuation.
