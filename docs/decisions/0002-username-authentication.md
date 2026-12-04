# ADR 0002: Username authentication and manual approval

Recorded 2026-12-03 from established owner decisions. Status: Accepted.

## Context

Username/password registration must not require real email/phone while reusing Supabase Auth. Access is limited to an approved community.

## Decision

Trim/lowercase and validate `[a-z0-9_]{3,24}`; map to `<username>@fcookbook.invalid`. Registration minimum 8. Backend creates member/pending, independently of untrusted metadata. Authorized review RPC controls statuses and protects administrator targets. Preserve established provider/session architecture.

## Consequences

Email recovery is unavailable; assisted recovery is separate scope. Client mapping cannot enforce the invariant against direct Auth APIs: investigate signup/email updates/settings in isolation. This ADR selects no hook/trigger. Real account mutations need approval. Real email/custom auth would change product/operational requirements and require a new decision.
