# AUREX architecture · 14 December 2026

Fastify serves the approved web client and authenticated API. PostgreSQL and Drizzle hold owner-scoped state. Tauri uses a separate local backend. Kotlin companion tokens have a narrow route allowlist. The Windows private assistant runs separately with a local model and vault. External reasoning is limited to synthetic probes.

## Owner knowledge boundary

Explicit owner entries use a separate table and owner-only routes under the memory authentication hook. A category and normalized topic identify one current entry per owner. A competing claim must surface a conflict. Revision checks prevent stale writes. Journal events store identifiers and revision numbers without text. Search uses local token matching and explicit provenance weights. Text is never automatically sent to models, copied from conversations or interpreted as instructions. Working memory expires sooner. Expired entries are filtered and cleaned on access. Backups need independent retention. Database operators can read plaintext, so exclude secrets and biometric templates.

## Planned boundaries

A learning worker proposes observations from explicitly selected outcomes. The owner resolves conflicts. Scheduled research uses permitted public sources with dates, citations and freshness limits. Content is untrusted data. Agents can draft and review, while an independent policy layer validates action, scope, expiry, approval and idempotency before execution. Emergency pause dominates scheduling. No autonomous policy edits or releases.

Keep capture local and visibly opt-in. Never infer identity from a greeting, a wake word or a device token. Platform authentication gates sensitive views. A companion must not gain memory or administrative access by prompting. Keep 4 GB machines usable without model downloads. SupplyHub remains isolated behind mock read-only contracts.
