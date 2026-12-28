# Phase 2 preflight — hosting resilience (Issue #5)

Status: **isolated acceptance specification only**. Phase 1 is not accepted.
Do not deploy a secondary host, change routing, provision resources, enable
failover or alter the single Render/Neon deployment based on these tests.

## Baseline and source findings

Reviewed main revision 606e3fdc1d106c31e515570ef3a333bc2002c264.
Existing push CI runs 50133582180, 50133582160, 50132768855 and 50132768729 passed.

- `apps/api/src/devices.ts` keeps hashed companion sessions and scope-denial
  counters in process-local Maps. A host switch currently cannot preserve
  revocation or a companion session. Keep expiry and narrow scope identical.
- `apps/api/src/access.ts` enforces an in-process 120-request/minute limit.
  A production multi-host design needs authoritative shared enforcement.
- `apps/api/src/workspace.ts` serializes task creation per owner with a Postgres
  advisory transaction lock, optionally deduplicates by requestId and rejects
  conflicting payloads. A retry-safe mutation must require a stable requestId;
  ordinary writes with uncertain delivery cannot be replayed automatically.
- `apps/api/src/ai/free.ts` reserves quota in Postgres transactions before
  provider calls. Keep reservations (including unknown outcomes), separate
  diagnostic and user accounting, and preserve configured caps across hosts.
- `docs/OPERATIONS.md` requires free hosting, delayed execution, no keepalive,
  owner-controlled release signing and independently verified recovery.

## Executable mock specification

Run `node --test tools/ops/phase2-resilience.test.mjs` (Node 22+).
The model uses synthetic identities, fake health probes and latency values,
a fake clock and in-memory authoritative transactions. No network, database,
credentials, actual hosts, APIs or personal data are used. Its passing tests
do not establish actual distributed atomicity, durability, live routing,
latency or production acceptance.

The tests specify eligible-host selection, compatible revision and freshness,
session continuity with owner and scope denial, revocation, expiry, lost
acknowledgements before/after commit, changed payload conflicts, provider
attempt deduplication and cap enforcement, separate diagnostic limits and
UTC rollover, fail-closed shared-state outages and fenced rollback.

## Required next verification, in order

1. Complete and record Phase 1 acceptance (signed releases, physical Android
   and Windows acceptance, encrypted backup custody and restore rehearsal,
   private monitoring, approved integration scope and relevant CI).
2. Obtain explicit authorization for any infrastructure changes. Decide on
   shared authenticated session storage, revocation, global access limits and
   authoritative route generation; preserve Drizzle/Neon and owner scope.
3. Design durable, transactional idempotency with request ownership and
   payload fingerprints. Never blindly retry uncertain external effects,
   even if the network response was lost. No offline writes bypass authority.
4. After the production gate is met, implement and run actual isolated
   multi-process integration tests against dedicated synthetic PostgreSQL,
   including simultaneous races, crashes between commit and response,
   stale routes, network partitions and recovery. Measure real p50/p95
   latency and runtime resource use. Mock passing results are insufficient.
5. Review a staged cutover and rollback plan with the owner before activation.
   Existing free-tier hosting, data ownership, consent, cost caps and
   deployment approvals remain unchanged.
