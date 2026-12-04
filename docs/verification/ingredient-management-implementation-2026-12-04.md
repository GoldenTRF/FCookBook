# Ingredient management implementation

Status: owner-confirmed Red, automated Green, Supabase migration application and local manual acceptance. Raw test logs and counts were not supplied. Hosted CI remains pending.

Three developers owned disjoint database, domain/service and UI files. The coordinator independently inspected the changes, authorization checks, RPC payloads, rollback boundaries, lock ordering, refresh behavior and keyboard/touch styles. Frozen test changes were compared byte-for-byte with the preimplementation snapshot and the new admin test hash matched. Static syntax checks for the four domain/service files and diff whitespace checks passed. Runtime tests, strict types, lint, build and PostgreSQL were not run by agents.

The editor now submits ordered IDs and local names. New names persist inside the recipe transaction. The admin page uses current-profile guarded routes and authorized RPC mutations. Renaming retains IDs, and deleting removes memberships while keeping recipes, including empty ones. Refactor assessment retained the existing recipe persistence validator, catalog pagination, read hook and dialog patterns. Further refactoring awaits Green.

## Owner verification

Run from the repository root with the pinned toolchain and the prepared dedicated test container.

```sh
npx vitest run tests/recipeRules.test.ts tests/recipeService.test.ts tests/recipeEditor.test.tsx tests/recipePages.test.tsx tests/adminIngredients.test.tsx tests/redirect.test.ts
node tests/recipes-db/run.mjs --container fcookbook-recipes-test-21
npm test
npm run lint
npm run build
```

Expected core results are 179 browser cases and 38 PostgreSQL cases passing. The full test command additionally checks strict application/test types. These are expectations pending actual output. Owner manual acceptance covers desktop/mobile, mouse/keyboard/touch, both themes, canonical recipe reads after catalog changes and live Supabase authorization.

## Database application and recovery

After isolated Green, the owner reviews and applies `supabase/migrations/20261204000200_recipe_ingredients.sql` to the intended environment after the original recipe migration. Confirm the existing recipe schema and original function signatures before application and obtain a restorable backup using the owner process. Apply the complete transaction once. The migration preserves existing recipe/catalog rows, revokes browser execution of standalone creation and adds mixed-save/admin capabilities. Old frontend bundles consequently cannot create new ingredient names after database cutover. Apply this database change before deploying the new browser bundle.

The implementation uses a transaction advisory lock shared by mixed saves and admin catalog mutations. These operations serialize to preserve name resolution and deletion consistency. Legacy saves with existing IDs use ordered row locks before recipe locks. This serialization is a deliberate implementation tradeoff and may make overlapping catalog writes wait.

An application error before commit rolls back the transaction. After a committed migration, preserve data and prepare a reviewed forward correction if needed. Do not automatically reset schemas or replay the fixture against Supabase. The disposable database runner recreates schemas and is suitable only for the guarded test container.
