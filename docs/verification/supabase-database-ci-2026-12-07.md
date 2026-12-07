# Database verification in GitHub Actions

The reusable `verify.yml` workflow adds a required database job after the application verification job. Both jobs use the same full revision. The database job starts a disposable PostgreSQL 17 Alpine container without network, published ports or mounted data. It waits for the TCP server, runs the baseline replay followed by the recipe integration suite, and stops the created container by ID when the step exits. The job uses no Supabase credentials. Failure blocks callers of the reusable workflow.

## Observed test cycle

- Before changes, the architect and developer each ran `./node_modules/.bin/vitest run tests/ciWorkflows.test.ts -t 'requires a revision and checks out exactly|allows only pinned official actions'`. Both runs passed two selected checks.
- After adding tests and before implementation, the developer ran `./node_modules/.bin/vitest run tests/ciWorkflows.test.ts -t 'database verification'`. Six checks failed because the database job or executable step was missing.
- After implementation, the architect reviewed the actual workflow and tests, then ran `./node_modules/.bin/vitest run tests/ciWorkflows.test.ts -t 'database verification|requires a revision and checks out exactly|allows only pinned official actions|uses pinned Node setup'`. Nine selected checks passed and ten were filtered. `git diff --check` passed.
- The developer also ran `./node_modules/.bin/vitest run tests/releaseWorkflows.test.ts tests/deployWorkflows.test.ts -t 'verifies the selected exact SHA|exact-SHA verification'`. Two selected checks passed.

The shell tests run the real workflow command against controlled Docker and Node boundaries. They cover readiness, cleanup, success, and failure propagation from container startup and each suite. Developer and architect retained the container lifecycle in one script block and reused the existing guarded test runners.

GitHub-hosted execution remains pending. The workflow is strict when a selected revision lacks the baseline runner, so adopting it can block a manual retry of a release from before these tests existed. Existing deployments and workflow triggers have not been changed. The owner runs `npm test`, `npm run lint` and `npm run build` from the repository root before approving publication of the branch. The first hosted check must observe the actual PostgreSQL tests and Docker cleanup.

The owner subsequently reported the staging smoke check, project tests and build green. Raw test totals were not provided. These results precede the separate staging automation workflow change and do not replace verification of that change.
