import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertTestContainer } from './support.mjs';

const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--container') {
    throw new Error('Usage: node tests/recipes-db/run-recipe-groups-dialog.mjs --container fcookbook-recipes-test-<suffix>');
}
const container = args[1];
assertTestContainer(container);
const result = spawnSync(process.execPath, ['--test', fileURLToPath(new URL('./recipe-groups-dialog.integration.mjs', import.meta.url))], {
    stdio: 'inherit', env: { ...process.env, GROUPS_DIALOG_TEST_CONTAINER: container }
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
