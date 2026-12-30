import { spawnSync, spawn } from 'node:child_process';

export function assertTestContainer(container) {
    if (!/^fcookbook-recipes-test-[a-z0-9][a-z0-9-]*$/.test(container ?? '')) throw new Error('Refusing a non-test container name');
    const result = spawnSync('docker', ['inspect', '--format', '{{index .Config.Labels "fcookbook.recipe-tests"}}|{{.HostConfig.NetworkMode}}|{{.State.Running}}', container], { encoding: 'utf8', timeout: 15000 });
    if (result.status !== 0 || result.stdout.trim() !== 'true|none|true') throw new Error('Require running dedicated container with fcookbook.recipe-tests=true and --network none');
    // Never consume URLs, PGHOST/PGDATABASE or caller-provided connection options.
}
export function sql(container, source) {
    const result = spawnSync('docker', ['exec', '-i', '-e', 'PGOPTIONS=-c statement_timeout=10000 -c lock_timeout=5000', container, 'psql', '-X', '-U', 'postgres', '-d', 'recipes_test', '-v', 'ON_ERROR_STOP=1', '-At'], { input: source, encoding: 'utf8', timeout: 15000 });
    if (result.status !== 0) throw new Error(result.stderr || 'psql execution failed');
    return result.stdout.trim();
}
export function session(container, source, marker = '', { keepOpen = false } = {}) {
    const child = spawn('docker', ['exec', '-i', '-e', 'PGOPTIONS=-c statement_timeout=10000 -c lock_timeout=5000', container, 'psql', '-X', '-U', 'postgres', '-d', 'recipes_test', '-v', 'ON_ERROR_STOP=1', '-At']);
    let output = '', errors = '';
    let readyResolve;
    const ready = new Promise(resolve => { readyResolve = resolve; });
    child.stdout.on('data', chunk => { output += chunk; if (marker && output.includes(marker)) readyResolve(); });
    child.stderr.on('data', chunk => { errors += chunk; });
    const done = new Promise((resolve, reject) => {
        const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Concurrent psql exceeded 15 seconds')); }, 15000);
        child.on('error', error => { clearTimeout(timer); reject(error); });
        child.on('close', code => { clearTimeout(timer); if (code === 0) resolve(output.trim()); else reject(new Error(errors || 'concurrent psql failed')); });
    });
    // Mark guarded failures handled while the coordinator polls; callers still await the original rejection.
    void done.catch(() => {});
    if (keepOpen) child.stdin.write(source + '\n');
    else child.stdin.end(source);
    const finish = tail => { if (!child.stdin.writableEnded && !child.stdin.destroyed) child.stdin.end(tail + '\n'); };
    return { done, finish, ready: marker ? Promise.race([ready, done.then(() => { throw new Error('Lock marker missing'); })]) : done };
}
export async function waitForLock(container, applicationName) {
    if (!/^fcookbook_[a-z_]+$/.test(applicationName)) throw new Error('Invalid test session name');
    const deadline = Date.now() + 4000;
    do {
        const waiting = sql(container, `SELECT count(*) FROM pg_stat_activity WHERE datname='recipes_test' AND application_name='${applicationName}' AND wait_event_type='Lock';`);
        if (waiting === '1') return;
        await new Promise(resolve => setTimeout(resolve, 20));
    } while (Date.now() < deadline);
    throw new Error('Second test session did not enter a PostgreSQL lock wait');
}
export const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const asUser = n => `SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid(n)}',true);`;
export const flourId = '20000000-0000-4000-8000-000000000001';
export const capabilities = `DO $$ BEGIN
    IF to_regprocedure('public.save_recipe(uuid,text,text,text[],uuid[],jsonb)') IS NULL
        OR to_regprocedure('public.get_recipe(uuid)') IS NULL
        OR to_regprocedure('public.delete_recipe(uuid)') IS NULL
        OR to_regprocedure('public.create_ingredient(text)') IS NULL THEN
        RAISE EXCEPTION 'Recipe feature missing: expected authorized recipe and ingredient RPC capabilities';
    END IF;
END $$;`;
export const mixedCapabilities = `DO $$ BEGIN
    IF to_regprocedure('public.save_recipe(uuid,text,text,text[],jsonb,jsonb)') IS NULL THEN
        RAISE EXCEPTION 'Missing mixed ingredient RPC: save_recipe with p_ingredients jsonb';
    END IF;
END $$;`;
export const adminIngredientCapabilities = `DO $$ BEGIN
    IF to_regprocedure('public.rename_ingredient(uuid,text)') IS NULL OR
       to_regprocedure('public.delete_ingredient(uuid)') IS NULL THEN
        RAISE EXCEPTION 'Missing ingredient administration RPCs: rename_ingredient and delete_ingredient';
    END IF;
END $$;`;
export const helpers = `CREATE FUNCTION pg_temp.assert_true(value boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %', message; END IF; END $$;
CREATE FUNCTION pg_temp.expect_state(statement text, expected text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual text;
BEGIN
    BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS actual = RETURNED_SQLSTATE; END;
    IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Expected SQLSTATE %, received % for %', expected, coalesce(actual,'success'), left(statement,120); END IF;
END $$;`;
export const save = (title = "'Пирог'", extra = {}) => `public.save_recipe(
        p_recipe_id => ${extra.id ?? 'NULL'}, p_title => ${title}, p_description => ${extra.description ?? "''"},
        p_category_ids => ${extra.categories ?? "ARRAY['dessert']::text[]"},
        p_ingredient_ids => ${extra.ingredients ?? `ARRAY['${flourId}']::uuid[]`}, p_links => ${extra.links ?? "'[]'::jsonb"})`;
export const literal = text => "'" + text.replaceAll("'", "''") + "'";
export const selections = rows => `${literal(JSON.stringify(rows))}::jsonb`;
export const saveMixed = (title = "'Пирог'", extra = {}) => `public.save_recipe(
        p_recipe_id => ${extra.id ?? 'NULL'}, p_title => ${title}, p_description => ${extra.description ?? "''"},
        p_category_ids => ${extra.categories ?? "ARRAY['dessert']::text[]"},
        p_ingredients => ${extra.ingredients ?? selections([{ name: 'Корица' }])}, p_links => ${extra.links ?? "'[]'::jsonb"})`;
// Issue #197: the old save_recipe is gone; suites save through the wizard RPC. Arguments are SQL fragments, like save();
// ingredients are plain objects whose missing keys get the wizard defaults.
export const v2Ingredients = rows => selections(rows.map(row => ({
    quantity: 1, unit: 'г', note: '', is_optional: false, is_to_taste: false, group: null, ...row
})));
export const saveV2 = ({
    id = 'NULL', title = "'Пирог'", description = "''", categories = "ARRAY['dessert']::text[]",
    ingredients = v2Ingredients([{ name: 'Мука' }]), links = "'[]'::jsonb", groups = 'NULL', published = 'NULL'
} = {}) => `public.save_recipe_v2(
        p_recipe_id => ${id}::uuid, p_title => ${title}, p_description => ${description}, p_category_ids => ${categories},
        p_cooking_time_minutes => NULL::integer, p_servings => 1, p_difficulty => 'medium', p_ingredient_groups => '[]'::jsonb,
        p_ingredients => ${ingredients}, p_steps => '[]'::jsonb, p_links => ${links},
        p_group_ids => ${groups}::uuid[], p_is_published => ${published}::boolean)`;
export const seedFlour = `INSERT INTO public.ingredients(id, name) VALUES ('${flourId}', 'Мука');`;
export function caseSql(container, body) {
    return sql(container, `BEGIN; ${capabilities} ${helpers} ${seedFlour} ${body} ROLLBACK;`);
}
