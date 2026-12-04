# ADR 0003: Shared recipes and frontend foundation

Recorded 2026-12-03 from established owner decisions. Status: Accepted.

## Context

This is a shared cookbook with equal mobile/desktop priority, rather than private creator-owned collections. The appearance should be calm and domestic.

## Decision

Every approved user shares recipe CRUD; authorship is metadata, not edit authorization. Schema/features require later approval. Retain React/TS/Vite/Router, Context auth/theme, Tailwind semantic tokens, local shadcn/Radix, Lucide, RHF/Zod. Warm/Cozy Russian UI, light/dark/system and shared responsive shells; accessible token variations take precedence over exact reference hex values.

## Consequences

Future RLS must permit approved edit/delete of other authors' recipes. Keep placeholders explicit. Auth Context is not a general server-state cache; evaluate TanStack Query only for demonstrated recipe requirements. Avoid premature abstraction/schema design.
