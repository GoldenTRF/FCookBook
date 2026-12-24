-- Issue #146: servings default 1 and difficulty default medium (NOT NULL, existing NULLs backfilled), cooking time stays
-- optional; owner-approved ranges servings 1-100 and cooking time 1-10080 minutes (7 days). No function, policy or
-- grant changes. Released clients never write these columns: save_recipe inserts without them and gets the defaults.
BEGIN;

-- Taken first so no recipe insert can slip a NULL in between the backfill and SET NOT NULL, or a value between the
-- range check below and the CHECKs. Inserts wait for the (short) migration; reads wait too under ACCESS EXCLUSIVE.
LOCK TABLE public.recipes IN ACCESS EXCLUSIVE MODE;

-- Out-of-range values are never rewritten: the migration stops with a clear message and the owner corrects the rows.
DO $$
DECLARE v_count bigint;
BEGIN
    SELECT count(*) INTO v_count FROM public.recipes
        WHERE servings NOT BETWEEN 1 AND 100 OR cooking_time_minutes NOT BETWEEN 1 AND 10080;
    IF v_count > 0 THEN
        RAISE EXCEPTION 'Issue #146: % recipe(s) have servings outside 1-100 or cooking_time_minutes outside 1-10080',
            v_count USING ERRCODE = '23514', HINT = 'Correct these recipes before applying the migration; nothing was changed.';
    END IF;
END $$;

-- Only NULL (never set) is backfilled; updated_at stays, since the recipe content did not change.
UPDATE public.recipes SET servings = coalesce(servings, 1), difficulty = coalesce(difficulty, 'medium')
    WHERE servings IS NULL OR difficulty IS NULL;

ALTER TABLE public.recipes
    ALTER COLUMN servings SET DEFAULT 1,
    ALTER COLUMN servings SET NOT NULL,
    ALTER COLUMN difficulty SET DEFAULT 'medium',
    ALTER COLUMN difficulty SET NOT NULL,
    ADD CONSTRAINT recipes_servings_check CHECK (servings BETWEEN 1 AND 100),
    -- NULL passes: it means «not specified».
    ADD CONSTRAINT recipes_cooking_time_minutes_check CHECK (cooking_time_minutes BETWEEN 1 AND 10080);

COMMIT;
