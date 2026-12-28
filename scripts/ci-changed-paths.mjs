// Classifies the files a PR changes (NUL-separated paths on stdin) for CI job selection (issue #215).
// Prints GitHub step outputs: code=<bool> runs lint/test/build, database=<bool> also runs the PostgreSQL suite.
// Pushes to master, release candidates and manual runs never use this: they always verify everything.
import { readFileSync } from 'node:fs';

const documentation = [/^docs\//, /\.md$/, /^\.claude\//];
const database = [
    /^supabase\//, /^tests\/recipes-db\//, /^tests\/supabase-baseline\//, /^src\/services\//, /^src\/types\//,
    /^scripts\//, /^\.github\/workflows\//, /^package\.json$/, /^package-lock\.json$/, /^\.nvmrc$/
];

function classifyChangedPaths(paths) {
    // An empty change list is unexpected for a PR; fail safe to full verification.
    if (paths.length === 0) return { code: true, database: true };
    const code = paths.filter(path => !documentation.some(pattern => pattern.test(path)));
    return { code: code.length > 0, database: code.some(path => database.some(pattern => pattern.test(path))) };
}

const paths = readFileSync(0, 'utf8').split('\0').filter(Boolean);
const result = classifyChangedPaths(paths);
console.error(`Changed paths: ${paths.length}; verify code: ${result.code}; verify database: ${result.database}.`);
console.log(`code=${result.code}\ndatabase=${result.database}`);
