# Architecture decisions

Accepted means an owner-approved choice, not that all planned parts are implemented. Supersede significant changed decisions with a new ADR and update current architecture/requirements.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-supabase-and-authorization.md) | Supabase and backend authorization | Accepted; remote specifics owner-reported |
| [0002](0002-username-authentication.md) | Synthetic username identifiers and approval | Accepted; invariant hardening unresolved |
| [0003](0003-shared-recipes-and-ui-foundation.md) | Shared recipes and frontend foundation | Accepted; recipes planned |
| [0004](0004-release-driven-delivery.md) | GitHub Flow and release-driven delivery | Accepted; local CI/release automation prepared, hosted acceptance pending |
| [0005](0005-exact-candidate-publication.md) | Release Please proposals, exact-SHA publication and release artifact retry | Accepted design; local implementation delivered, hosted activation pending |
| [0006](0006-user-administration-and-deletion.md) | Status administration and server-side Auth account deletion | Owner-approved design; local implementation verified with focused tests; live deployment/acceptance pending |
| [0007](0007-recipes-and-author-permissions.md) | Shared recipe reads, author/admin edits and atomic persistence | Owner-approved design; Red and automated Green confirmed; application/live acceptance pending |
| [0008](0008-ingredient-persistence-and-administration.md) | Save-time ingredient persistence and shared catalog administration | Superseded by ADR 0011 |
| [0010](0010-supabase-environments-and-migrations.md) | Isolated Supabase environments, complete baseline and exact-release migration promotion | Staging and baseline verified; owner requested release integration, production activation pending. 0009 reserved for stashed issue #19 |
| [0011](0011-recipe-owned-ingredients.md) | Recipe-owned ingredients and separate quantity and unit | Implemented and verified in isolated PostgreSQL; local Supabase browser acceptance pending |
