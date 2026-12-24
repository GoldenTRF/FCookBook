# FCookBook

A private collaborative cookbook for a controlled community of approved users. Approved users can read and create recipes. Only the creator or an approved administrator can edit or delete a recipe. Implemented: authentication with manual approval, user administration, and the recipe list, creation, editing and deletion, with fixed categories, links and recipe-owned ingredients, and a My Recipes list of the user's own recipes. News, Random Recipe and the administration overview are placeholders. Current status and outstanding acceptance are in the [roadmap](docs/roadmap.md).

## Stack

React, strict TypeScript, Vite, React Router, Tailwind CSS, shadcn/ui and Radix, Lucide, Fontsource (self-hosted Inter and Lora), React Hook Form and Zod. Supabase provides Auth, PostgreSQL, RLS and RPC. Cloudflare Workers serves static assets. Tests use Vitest, Testing Library and jsdom. Exact versions are in `package-lock.json`.

## Local setup

1. Use Node.js 24 LTS through your own version manager, without replacing system/global Node. With an existing nvm setup, run `nvm install` and `nvm use` in this directory: `.nvmrc` pins 24.23.0, whose official Linux x64 distribution bundles npm 11.21.3. Check `node --version` and `npm --version` before proceeding. The project supports Node `>=24.23.0 <25` and npm `>=11.21.3 <12`; these are the tested project floors, not claims that earlier Node 24 patches are incompatible with dependencies. See [official Node downloads](https://nodejs.org/en/download) for a user-managed alternative.
2. Run `npm ci` with the project lockfile, without `--legacy-peer-deps` or `--force`. Clean Linux x64 installation, tests/lint/build and the full dependency tree pass on the pinned toolchain; other platforms remain unverified. The prior AJV mismatch is repaired; the exact-Miniflare ws override, residual embedded-code assessment and unchanged install-script warnings are documented in [dependency verification](docs/verification/dependency-remediation-2026-12-03.md). Do not silently re-resolve dependencies or approve scripts to hide warnings.
3. Copy `.env.example` to `.env.local`; set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for an authorized environment. These are build-time values. Never use a secret/service-role key. Actual local environment files are ignored.
4. Run `npm run dev` and open the URL printed by Vite. Use isolated accounts/projects for integration tests; do not mutate existing accounts without permission.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Vitest followed by strict application/test TypeScript |
| `npx vitest run tests/guards.test.tsx -t 'redirects a guest'` | Example focused test |
| `npm run lint` | ESLint, including Node ESM validation scripts |
| `PR_TITLE='feat(auth): add approval screen' node scripts/validate-pr-title.mjs` | Validate a Conventional PR title locally |
| `npm run build` | TypeScript project build and production assets in dist |
| `npm run preview` | Local production preview |
| `git diff --check` | Tracked-diff whitespace checks |
| `npx wrangler deploy --dry-run --config wrangler.json` | Packaging check without deployment |

Production deployment happens through the release workflow. It applies staging and then production migrations before deploying the retained artifact. This path requires owner-enabled repository flags, and the deployment fails while they are off. Production SQL activation is pending. `npx wrangler deploy` and any manual workflow run require explicit owner authorization. See the [release process](docs/release-process.md) and [GitHub/Cloudflare setup](docs/history/github-cloudflare-setup.md). The owner selected the target: a usable [v1.0.0 with authentication, administration and adding dishes without photos](docs/requirements.md#v100-release-boundary).

## Project knowledge

- [Supabase environment separation and migration task](docs/history/supabase-environments-task.md) — staging has the verified migration chain. Current status is in the [roadmap](docs/roadmap.md).
- [Agent workflow, roster and mandatory TDD](AGENTS.md); role definitions and skills live in `.claude/agents/` and `.claude/skills/`
- [Architecture and trust boundaries](docs/architecture.md)
- [Approved requirements](docs/requirements.md)
- [Recipe requirements (issue #11)](docs/recipe-feature-requirements.md)
- [Ingredient management requirements](docs/history/ingredient-management-requirements.md)
- [Roadmap and acceptance](docs/roadmap.md)
- [Technical debt](docs/technical-debt.md)
- [Administration setup, backend inventory and verification](docs/verification/admin-users-preparation-2026-12-04.md)
- [Release policy and proposed process](docs/release-process.md)
- [Architecture decisions](docs/decisions/README.md)
- [Handover assessment and release-infrastructure task proposal](docs/history/release-infrastructure-plan.md)

Documentation updates are part of task completion. Russian user-facing text; English identifiers, documentation, delegated tasks and commit messages.
