# ADR 0003: Shared recipes and frontend foundation

Recorded 2026-12-03 from established owner decisions. Status: Frontend foundation accepted; recipe edit/delete permissions superseded on 2026-12-04 by the owner-approved [issue #11 requirements](../recipe-feature-requirements.md).

## Context

This is a shared cookbook with equal mobile/desktop priority, rather than private creator-owned collections. The appearance should be calm and domestic.

## Decision

Every approved user shares recipe CRUD; authorship is metadata, not edit authorization. Schema/features require later approval. Retain React/TS/Vite/Router, Context auth/theme, Tailwind semantic tokens, local shadcn/Radix, Lucide, RHF/Zod. Warm/Cozy Russian UI, light/dark/system and shared responsive shells; accessible token variations take precedence over exact reference hex values. Owner-accepted exception (2026-12-09): the Create Dish V2 form field borders follow the exact Figma values, see [create-dish-v2-v2.md](../ui-specs/create-dish-v2-v2.md) UI-036.

## Consequences

The original shared edit/delete rule above is historical: issue #11 restricts editing/deletion to the creator or an approved administrator. All approved users still read/create recipes. Keep placeholders explicit until implementation. Auth Context is not a general server-state cache; evaluate TanStack Query only for demonstrated recipe requirements. Avoid premature abstraction/schema design.
