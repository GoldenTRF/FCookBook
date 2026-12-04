# ADR 0001: Supabase and backend authorization

Recorded 2026-12-03 from established owner decisions. Status: Accepted.

## Context

A small collaborative application needs controlled access and low operational cost. A separate server would introduce additional hosting and maintenance without a present requirement.

## Decision

Static React frontend on Cloudflare Workers; Supabase Auth/PostgreSQL/RLS/RPC backend, one browser client and service boundary. Auth/RLS/grants/authorized functions are the security boundary; guards control presentation. Never expose service-role keys. Storage/Realtime only for justified approved needs.

## Consequences

Test denied as well as allowed DB operations; inspect grants/function security. UI tests cannot prove RLS. Managed-service quotas/costs apply. A separate server is a future justified alternative. Capture actual remote schema before migrations; this ADR is not SQL evidence.
