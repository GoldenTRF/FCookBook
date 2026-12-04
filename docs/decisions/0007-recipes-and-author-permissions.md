# ADR 0007: Recipes and author permissions

Recorded 2026-12-04. Status: Owner-approved design; owner-confirmed Red and automated Green; migration application and live acceptance pending.

The immediate ingredient persistence decision is superseded by [ADR 0008](0008-ingredient-persistence-and-administration.md).

## Decision

Issue #11 supersedes ADR 0003's shared edit/delete policy. Current approved members may read all recipes and create recipes. Only the creator or a current approved administrator may edit/delete a recipe. PostgreSQL authorization is authoritative; UI controls reflect these permissions.

Use versioned PostgreSQL migrations, shared ingredient/category dictionaries and authorized RPC for atomic recipe/relationship writes. Derive authorship from the authenticated identity. Keep recipes when an account is deleted, null their creator reference and retain administrator management. New ingredients persist immediately when selected, independently of saving/cancelling the recipe.

The owner approved UTF-8 byte validation, fixed categories, optional HTTP/HTTPS links and the UI scope in [issue #11 requirements](../recipe-feature-requirements.md). The owner applies database changes; this design does not authorize remote mutation, commits or release publication.

## Verification

The owner selected a task-specific test-package workflow: Test-creator writes tests, the owner confirms behavioral Red, implementators work in disjoint areas, then the owner confirms Green. Isolated PostgreSQL tests must verify authorization and transaction behavior; SDK mocks alone do not prove RLS. Requirements approval and prepared tests do not imply implementation or verified behavior.
