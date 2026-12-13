# AUREX

A single-owner assistant with a TypeScript API, Drizzle PostgreSQL storage, a web workspace and Windows and Android preview clients.

**Preview only.** See [installation, deployment inventory and recovery](docs/OPERATIONS.md) and [GitHub Actions](https://github.com/mazoetino/Aurex/actions). Use test data until production acceptance passes.

Run `npm ci`, `npm run build` and `npm test` with Node 22. Database tests require a migrated, disposable AUREX_TEST_DATABASE_URL. Production credentials must stay out of this public repository.

## Private AI and specialist routing

For local-only prompts use [AUREX Private](tools/private/README.md). Its separate Windows terminal runs a local model and saves only explicit notes with encrypted storage. The hosted web application uses Neon and does not provide device-only storage. The [Concord.tech connector](tools/concord/README.md) is an independent opt-in online utility.

Automatic routing selects from 17 specialist roles by counting distinct skill matches, weighting the title above the description. A second role reviews mixed-domain tasks when a local model is configured. Privacy and security review take priority. These are role prompts sharing one local model. No quality or throughput advantage is assumed without measurement. Cloud tests use a fixed synthetic prompt only.
