# Ingredient management — test package

Status: the owner confirmed behavioral Red and automated Green, applied the Supabase migration and reported local manual acceptance. Raw logs and baseline counts were not supplied. See the [approved requirements](../history/ingredient-management-requirements.md).

## Coverage and review

The test creator adapted the old editor, validation, service and PostgreSQL tests for save-time persistence. Tests for immediate catalog insertion were replaced, and legacy recipe tests now seed existing ingredients through fixture setup. Regression coverage remains for existing-ID saves, recipe authorization, ordering and account deletion. The coordinator reviewed editor and administrator interactions, SDK assertions, database fixture isolation, rollback and concurrent session assertions. CSS colors, pointer behavior, theme contrast and live Supabase behavior still require manual acceptance.

## Owner baseline

Use the pinned project toolchain and install dependencies in the repository with `npm ci` if they are absent. Run the previous tests on an extract of the unchanged `HEAD` with access to the installed dependencies.

```sh
npx vitest run tests/recipeRules.test.ts tests/recipeService.test.ts tests/recipeEditor.test.tsx tests/recipePages.test.tsx tests/router.test.tsx tests/navigation.test.tsx tests/redirect.test.ts tests/guards.test.tsx tests/adminUsers.test.tsx tests/App.test.tsx
node tests/recipes-db/run.mjs --container fcookbook-recipes-test-21
```

Expected baseline is passing browser tests and 26 passing PostgreSQL cases. The database runner only accepts the dedicated, network-disabled fixture container. If it does not exist, provision it and wait for readiness:

```sh
docker run --detach --rm --name fcookbook-recipes-test-21 --label fcookbook.recipe-tests=true --network none --env POSTGRES_DB=recipes_test --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine
docker exec fcookbook-recipes-test-21 pg_isready -U postgres -d recipes_test
```

## Owner Red and Green

Run the following from the repository working copy. The first command should fail on unchanged production code because the editor still calls the standalone ingredient write before the recipe is saved.

```sh
npx vitest run tests/recipeEditor.test.tsx -t 'adds a new ingredient locally and cancels creation without a write'
npx vitest run tests/recipeRules.test.ts tests/recipeService.test.ts tests/recipeEditor.test.tsx tests/recipePages.test.tsx tests/adminIngredients.test.tsx tests/redirect.test.ts
node tests/recipes-db/run.mjs --container fcookbook-recipes-test-21
npx tsc -p tsconfig.test.json
```

Static Red prediction: the core browser package has 179 cases, with 42 intended failures from the old editor and payload contracts or absent administrator capabilities. The database package has 38 cases, with 15 intended failures from the absent mixed-save/admin RPCs and the old standalone write still being accepted. Type checking should pass. Fixture, import, compile and environment errors do not establish Red.

After owner-confirmed Red and implementation, rerun the same commands. Expected Green is all cases passing. Final owner checks additionally include `npm test`, `npm run lint` and `npm run build`. Verify the CSS interactions in both themes with mouse, keyboard and touch. Record authorized live database and browser acceptance separately from the isolated PostgreSQL result.
