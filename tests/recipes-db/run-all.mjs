// Runs every isolated PostgreSQL suite in order against one throwaway container (issue #215).
// CI calls this file instead of listing suites in verify.yml, so a checked-out revision always runs its own list.
// Each suite validates the container name itself. Add a new suite runner to this list.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const recipeSuites = [
    'run.mjs', 'run-groups.mjs', 'run-images.mjs', 'run-publication.mjs', 'run-group-management.mjs', 'run-dish-types.mjs',
    'run-recipe-schema.mjs', 'run-ingredient-count.mjs', 'run-recipe-defaults.mjs', 'run-recipe-page-read.mjs',
    'run-reactions.mjs', 'run-group-colors.mjs', 'run-favorites.mjs', 'run-favourite-ghosts.mjs', 'run-recipe-groups-dialog.mjs',
    'run-recipe-save-v2.mjs', 'run-wizard-units.mjs', 'run-drop-save-recipe.mjs',
    'run-admin-hidden-recipe-groups.mjs'
];

const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--container' || !args[1]) {
    console.error('Usage: node tests/recipes-db/run-all.mjs --container fcookbook-recipes-test-<suffix>');
    process.exit(2);
}
const container = args[1];
const here = dirname(fileURLToPath(import.meta.url));

const runs = [
    { args: ['--test', join(here, '..', 'supabase-baseline', 'auth-profiles.integration.mjs')], env: { BASELINE_TEST_CONTAINER: container } },
    ...recipeSuites.map(suite => ({ args: [join(here, suite), '--container', container], env: {} }))
];
for (const run of runs) {
    const result = spawnSync(process.execPath, run.args, { stdio: 'inherit', env: { ...process.env, ...run.env } });
    if (result.status !== 0) process.exit(result.status ?? 1);
}
