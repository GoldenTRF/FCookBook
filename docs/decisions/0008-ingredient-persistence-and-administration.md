# ADR 0008: Ingredient persistence and administration

Status: Historical decision, superseded by [ADR 0011](0011-recipe-owned-ingredients.md).

## Decision

Issue #21 supersedes the immediate ingredient persistence decision in [ADR 0007](0007-recipes-and-author-permissions.md). The recipe editor holds new ingredient names locally. An authorized recipe save resolves names and persists any new rows together with the recipe and its relationships in one PostgreSQL transaction. The follow-up migration disables standalone ingredient creation by browser callers and preserves the existing-ID recipe-save RPC for compatibility.

A current approved administrator can rename or delete a catalog ingredient through authorized RPC. Renaming preserves the ID. Deletion removes its relationships atomically and preserves affected recipes, including those left with an empty ingredient list. A later editor save requires at least one ingredient.

See the [issue #21 requirements](../history/ingredient-management-requirements.md) for the browser and database contract, rollout compatibility and acceptance scenarios. The owner confirms Red and Green and controls remote application.
