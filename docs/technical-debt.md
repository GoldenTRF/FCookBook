# Technical debt and verification limits

Updated 2026-12-09 for `master` a7fd42d. Priorities:

- **P0:** a confirmed critical or blocking defect.
- **P1:** resolve or explicitly assess before the intended production release.
- **P2:** planned improvement.

No P0 defect is known. An unknown exposure is neither a proven vulnerability nor a reason to dismiss it. The cited evidence keeps its original date and limits.

| ID | Priority | Issue | Resolution and release relevance |
| --- | --- | --- | --- |
| TD-01 | Resolved | Hosted CI on the pinned Node 24 toolchain was unverified. | Hosted PR and master CI pass. The owner reported this, and every merged PR since PR #1 depends on it ([setup record](github-cloudflare-setup.md)). Platforms other than Linux x64 remain unverified. The machine's system Node is not changed. |
| TD-02 | P1 residual assessment | An exact-Miniflare scoped override patches external `ws` to 8.23.1, and audit reports zero. Miniflare still embeds its own unbounded copy of the ws code inside containers-shared. | Whether that embedded copy is reachable remains unproven; the current configuration serves static assets only. Remove the override through TDD once upstream ships a patched ws, and assess the embedded code separately ([evidence](verification/dependency-remediation-2026-12-03.md)). |
| TD-03 | P2 | One static JS entry: 757.62 kB, 230.08 kB gzipped, measured 2026-12-03. All routes are imported eagerly. | Re-measure and break down package contributions, then add lazy-loading boundaries where they pay off. Do not split chunks only to hide the warning. Not a release blocker by itself. |
| TD-04 | P1 | The synthetic-email mapping is enforced only on the client. The backend has no inspectable protection that keeps the address immutable. | Run isolated tests: email change, sign-up with another domain, malformed names, collisions, privileged metadata. Inspect the actual trigger and Auth configuration before choosing a hook or trigger. This blocks the release if a bypass is confirmed. |
| TD-05 | P1 partially addressed | Before this work, the remote database was managed by hand and had no replayable baseline. | The migration chain is now complete. Staging is verified, and production history is reconciled with the first four migrations ([promotion](operations/supabase-production-promotion.md)). Remaining: hosted activation of production SQL application and its first recorded run, and rollout of the issue #41 migrations. |
| TD-06 | P1 | Release publication and retained-artifact deployment run on hosted Actions. The owner accepted v0.1.0. v0.1.1 needed a manual retry after its immediate smoke check failed. | Accept the release-integrated migration gate on a real release and record each deployment. An intentional rollback procedure is still missing ([setup record](github-cloudflare-setup.md)). |
| TD-07 | P2 partially addressed | The user directory loads all authorized profiles in bounded pages, with an exact count and stable ordering. | No artificial user cap. User-visible pagination and search beyond the status tabs, and consistent snapshots across pages, remain future work. |
| TD-08 | P2 | Profile status refreshes only manually. There is no Realtime, no polling and no guaranteed refresh on a same-user auth event. | The backend denies revoked access even when the UI is stale. Add synchronization when there is a reason to. |
| TD-09 | P2 | Synthetic addresses cannot receive password recovery email. | Needs a separate design for secure assisted recovery. No recovery is promised today. |
| TD-10 | P1 remaining matrix | The owner confirmed the core live flows only: wrong password, login, reload, logout, registration → pending. | Full role transitions, duplicate registration and remote security checks remain ([record](verification/auth-ui-manual-acceptance.md)). A successful login does not prove that RLS or the identifier invariant works. |
| TD-11 | P2 | No browser end-to-end target in the repository. Earlier Chrome QA used a temporary harness with mocked HTTP. Physical devices, other browser engines and full assistive-technology checks are not verified. | Add a reproducible browser target when approved. |
| TD-12 | Resolved | The application was not tracked in Git, and the remote state was not inspected. | The application has been integrated through PRs since PR #1 (`cf275cc`), and releases v0.1.0–v0.3.0 published from `master` ([CHANGELOG](../CHANGELOG.md), [setup record](github-cloudflare-setup.md)). Residual constraint: GitHub Free has no branch protection for private repositories, so "green CI before squash merge" is an owner procedure. |
| TD-14 | P2 | Merging a Release PR whose CI is red (for example without its News entry, [ADR 0013](decisions/0013-user-facing-news-and-release-gate.md)) leaves the `autorelease: pending` candidate permanently failing `verify`: no publication, no new proposal, red master CI. There is no branch protection on GitHub Free. | Owner procedure: never merge a red Release PR. Write and test a recovery procedure for a stuck pending candidate before it is needed. |
| TD-13 | Resolved | AJV placement mismatch | Fixed by a lockfile-only repair ([evidence](verification/dependency-remediation-2026-12-03.md)). |

## Exposure notes

- [Supabase `updateUser`](https://supabase.com/docs/reference/javascript/auth-updateuser) supports email updates in general. That alone does not prove this project's settings allow bypassing the synthetic-email rule (TD-04). Only an isolated investigation can establish it.
- Issue #41 removes the `ingredients` view. A browser that still runs the previous build will get an error when it requests that view, until the page reloads ([ADR 0011](decisions/0011-recipe-owned-ingredients.md)).
