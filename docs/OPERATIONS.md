# AUREX preview operations and handover

## Deployment record · 13 December 2026

Release decision stays on hold. Only test data should be used. The [hosted preview](https://aurex-assistant.onrender.com) is for acceptance testing only.

| Component | Evidence and remaining gate |
| --- | --- |
| GitHub | mazoetino/Aurex is public. Actions builds on push. [Native packages](https://github.com/mazoetino/Aurex/actions/runs/49137229058) built from c21e49e. No production signing or trusted updater. |
| Windows | Tauri installer launches a separate local server through WebView. Confirm installation, removal, microphone permissions and session lock on Windows before release. |
| Android | Kotlin debug APK supports single messages and task list/create. Its build checks the APK signature. Pairing on a physical device, production signing and native voice are outstanding. |
| PostgreSQL | Two Drizzle migrations, six tables. Dedicated Neon Free PostgreSQL 16 database provisioned. Rehearse recovery in an isolated target before production. Never import shared production credentials. |
| Render | AUREX Hobby workspace, Frankfurt Free Docker service, automatic deployment off. The blueprint is a reference. Do not create a duplicate service. |
| Cloudflare | Worker and assets in deploy/cloudflare. No verified URL, R2 bucket, automatic backup schedule or retention policy. |
| AI | Real prompts are kept out of external model adapters. Only fixed synthetic diagnostics may reach Gemini or Groq. No live cloud provider acceptance. Use the Windows private terminal for local-only data. |
| Speech | Server-side FFmpeg, whisper-cli and Piper require separately installed binaries and models. The preview container does not bundle them. |
| Integrations | SupplyHub has an isolated read-only health contract. No business records, social publishing or unrestricted computer control are enabled. |

## Private model and routing update

Use [AUREX Private for Windows](https://github.com/mazoetino/Aurex/actions/runs/49158290315/artifacts/16694128440) for sensitive prompts. Verify the archive SHA-256 e60f45b6755050dd93ee668b82e388a350e1a5946255bb1f341186faefb7e0b0 and follow the [private launcher instructions](../tools/private/README.md). This is a terminal application. The Tauri preview and Android app are separate clients. The hosted web app uses remote storage and must not be treated as device-only.

At 28f849f, [CI](https://github.com/mazoetino/Aurex/actions/runs/49158290272) passed 29 primary tests and two Concord fixture tests, the encrypted restore drill and the browser flows at 390 and 1280 pixels. [Private inference](https://github.com/mazoetino/Aurex/actions/runs/49158290315) passed on Linux with Qwen 2.5 0.5B, a fixed arithmetic prompt, encrypted note round trip and a developer plus security review. These checks verify execution. They do not benchmark speed or accuracy on a Windows PC. Physical device acceptance and production signatures remain outstanding.

Use the [separate Concord adapter](../tools/concord/README.md) only for an organization that approves read-only OAuth access. No live connection or record retrieval is claimed. User prompts, notes and task payloads never go into this connector. Hosted specialist assignments describe a plan. Model-based reviews require local inference.

## Hosted database checkpoint

On 13 December 2026 the dedicated AUREX project was created in Frankfurt with compute set to 0.25 CU. The empty database received both migrations from the Drizzle migration reader in a single transaction. The migration journal contains two entries. Six application tables and five validated foreign keys were verified.

The runtime role can read the single owner, append conversation history and audit events, and update tasks and executor controls. Permission checks denied owner modification, audit deletion and public schema creation. Runtime login and reads succeeded. Keep the migration owner out of the backend environment. Retrieve the existing owner's UUID privately from the dedicated users table. Do not provision a second owner for this deployment.

Render reported the initial preview live at revision e12d078 in the dedicated AUREX Hobby workspace with no payment card. The backend serves the web client. Cloud AI and server speech stay off. The calculation worker is enabled for /calc and /margin only. In the Render service Environment panel, securely copy AUREX_TOKEN directly into the owner vault. Never use it on Android. Production backup storage and automatic billing remain disabled.

## Windows and web setup

Use Node 22 and a dedicated PostgreSQL 16 database. Work from the repository root. Use the tested source revision for the backend. Keep the server bound to loopback for local use.

1. Run `npm ci` then `npm run build`.
2. Copy apps/api/.env.example to apps/api/.env only if no existing file is present. Protect the file with owner-only access. Set DATABASE_URL to the dedicated database, AUREX_OWNER_ID to a stable UUID and AUREX_TOKEN to a password-manager-generated random token of at least 32 bytes encoded as hex. Keep cloud AI, voice and executor switches off initially. The example values are placeholders.
3. Run `npm run db:migrate -w @aurex/api`. Run `node provision.mjs` from apps/api so dotenv sees that file. Return to the root and run `npm start -w @aurex/api`.
4. Verify http://127.0.0.1:4000/health and confirm the process on port 4000 belongs to this installation before entering a token. Open http://127.0.0.1:4000/ and unlock. Queue and cancel a test task. A successful health response alone proves only HTTP liveness.
5. For a Windows test machine, download windows-preview from the native build, extract and run the NSIS installer under a standard account. Follow device policy for unsigned binaries. Start the backend separately before choosing Open local workspace. The installer contains the client only.

## Android pairing

Use a dedicated test device and a verified HTTPS deployment. Extract android-preview and install the debug APK through the device's approved test process. In the web workspace open Android access, create a companion token and transfer it privately to the phone. Enter the trusted HTTPS origin without a path or port and the temporary token. Never use the owner token on the phone. Verify a test task appears on both clients and revocation denies the next phone request.

A token permits reading all owner tasks and creating tasks and single chat messages. It expires after an hour or a server restart. Five tokens are supported per process. Revoke all disconnects every companion on that instance. Run a single instance until distributed revocation is supported.

## Hosting and cost controls

- Use dedicated free accounts without billing or overage capability. Verify remaining limits in each dashboard before activation. If free capacity or eligibility is unclear, leave the resource off. Never share a database, workspace budget or keys with SupplyHub.
- Apply the migrations and provision the owner through a trusted administrative environment before starting Render. Use a restricted runtime database role. The blueprint leaves automatic deployment off. Populate secrets in the service environment. Keep generated AUREX_TOKEN in the owner's vault. Do not place service keys in clients or public workflows.
- Set AUREX_ORIGIN in the Worker environment to the exact verified HTTPS Render origin with an aurex-prefixed hostname and no trailing slash. Deploy from deploy/cloudflare with Wrangler. Verify redirect rejection, unauthorized requests, frontend unlock and companion revocation before distributing the URL. Leave R2 inactive until hard cost controls and restore tests are available.
- Cloud AI is limited to synthetic tests. Leave AUREX_FREE_AI_ENABLED off until the providers' billing settings and models are verified. If enabled, the authenticated POST /api/v1/diagnostics/reasoning accepts no body or query parameters. It sends only a fixed arithmetic fixture. The shared limit defaults to ten attempts per UTC day. GET /api/v1/usage reports reservations. No cloud provider receives user chats, tasks, notes or transcripts through these routes.
- Use /help, /calc 45 * 12, /margin 80 100, /note sample reminder, /notes and /tasks in a web conversation. Commands are stored in the dedicated hosted database. Notes belong to the selected conversation and are excluded from model history. Android single chat supports /calc and /margin.
- With AUREX_EXECUTOR_ENABLED=true and no local model, only tasks beginning with /calc or /margin followed by a space run automatically. Other tasks remain queued. Choose an optional local date and time. Wakeups are best effort, and a sleeping host runs eligible work when it restarts. Check Tasks → Refresh for results. Pause persists across restarts.
- Keep AUREX_LOCAL_MODEL unset on Render. For private AI reasoning on a separate local installation, configure a loopback Ollama model and a dedicated local database. Review pending tasks before enabling any model-backed worker. FFmpeg, whisper-cli and Piper require local binaries and models. Set WHISPER_MODEL and PIPER_MODEL before enabling AUREX_VOICE_ENABLED. Browser read-aloud requests an installed local English voice only.

## Incident response, backups and credential rotation

1. Pause the worker in Tasks. Pause persists across restart and blocks new claims. Active calls may finish. For an emergency stop, suspend the service and stop local processes. Revoke companion access and provider keys if compromise is suspected. Check task.claimed, task.interrupted, executor.paused and executor.resumed events. Investigate claims older than ten minutes before manually resubmitting.
2. Before each migration and daily during use, set libpq connection variables for AUREX only. Use a protected password file. Mount a separate high-entropy key file at AUREX_BACKUP_KEY_FILE. With Bash, PostgreSQL tools and GnuPG run `bash tools/ops/backup.sh /protected/aurex-YYYYMMDD.gpg` with a unique filename. Store both encrypted data and checksum separately from the key. Verify custody of the checksum.
3. Restore only into an empty dedicated database named aurex_restore_ followed by lowercase letters, digits or underscores. Set PGDATABASE to that name. Run `bash tools/ops/restore.sh /protected/aurex-YYYYMMDD.gpg`. Compare all six tables, migrations and access controls. Start an isolated instance with execution disabled and verify history. Obtain owner approval before production cutover or destructive cleanup. Retain the original database for rollback.
4. Keep a vault entry for each provider, the database role, backend owner token, backup keys and future signing keys. Record owner, recovery method, scopes, renewal date and last successful test. Use MFA and store recovery codes separately. Never paste secrets into issues, screenshots, chat or build logs.
5. Rotate by provisioning a replacement, updating the private environment, restarting, testing and revoking the old credential. Preserve the owner UUID. Test that the old token fails. Keep old backup keys available for retained archives. Transfer vault access through the password manager and confirm independent recovery before removing another administrator.

## Verification

Set AUREX_TEST_DATABASE_URL only to an isolated migrated test database and run `npm test`. Without it the database tests skip. Check CI for the restore drill, container health and browser tests. CI uses synthetic microphone input and simulated provider responses. Actual devices, cloud integrations, production billing controls, alert delivery, signed updates and emergency shutdown still require acceptance.

## Live preview verification

Revision e782e1f passed [CI run 49155349559](https://github.com/mazoetino/Aurex/actions/runs/49155349559) with 24 tests, zero failures and zero skips. The six-table recovery drill and Chromium checks at 390 and 1280 pixels passed. Render reported this revision live on 13 December 2026. The process verified denied unauthenticated access followed by successful authenticated reads of tasks, conversations and agents before listening. The public login page and /health returned the expected preview state. This is a read-only smoke test. Live provider calls and physical device tests remain open.

The [updated backend archive](https://github.com/mazoetino/Aurex/actions/runs/49155349559/artifacts/16693352970) has SHA-256 b1c548918b2ff75beee88c71f3d3f7f2bee26f74e4b1c3ec2f29947007983bf1. The older container below predates the startup gate.

## Acceptance record

[Backend build 4d8ed60](https://github.com/mazoetino/Aurex/actions/runs/49152147329) passed. The previous restore check assumed all tables had an id column. Revision 37f989d corrected the ordering and included table names in the digest.

| Check | Result |
| --- | --- |
| TypeScript build, migrations and Node tests | Passed locally and in CI. Local count was 23 passed, zero skips. |
| Authentication and quotas | Token checks, scoped access, expiry, revocation, request limit and task budget passed. |
| Postgres | Conversation history, owner isolation, specialist execution, persisted pause, interrupted claim recovery and no replay passed. |
| Provider and speech | Simulated fallback, refusal, budget, free-route filtering, loopback inference, synthetic audio and cleanup passed. Real models pending. |
| Edge and business | Asset policy, origin rejection and isolated read-only transport passed. No live integrations tested. |
| Device bridge | Signed job validation, denial and replay checks passed in process. No physical device control verified. |
| Recovery | Encrypted dump, fresh restore, six-table digest and rejection of a nonempty target passed. |
| Container and Chromium | Health, unlock, companion token issue/revocation, task create/cancel, missing-provider handling, fake microphone capture and lock passed at 390 and 1280 pixels. |
| Native previews | Compilation and packaging passed. No device installation or production certificate verified. |

The SHA-256 values below identify GitHub artifact archives. They do not certify the publisher. Compare the downloaded ZIP using Get-FileHash on Windows or sha256sum on Linux before extracting.

| Archive | SHA-256 |
| --- | --- |
| [Windows](https://github.com/mazoetino/Aurex/actions/runs/49137229058/artifacts/16686570096) | 39d421c60a118da5b9a3f1cd6af8b846fb6c87c9a3cb90fdf916f2d997f820ac |
| [Android](https://github.com/mazoetino/Aurex/actions/runs/49137229058/artifacts/16685738673) | 0e666d5eed3dd2649bbc377c516cd409f25eb92c6774f9181bc8707c603a80ce |
| [Linux AMD64 container](https://github.com/mazoetino/Aurex/actions/runs/49152147329/artifacts/16692098350) | 88ab935ebedad7ca587c3e8a895eb08f68e69e4e155d98dfce99183a8a3f073f |

For the container, extract the archive, verify the inner file with `sha256sum -c SHA256SUMS`, then use `docker load -i aurex-linux-amd64.tar.gz`. Migrate and provision the dedicated database first. Use a private environment file with HOST=0.0.0.0 and a database endpoint reachable from the container. Bind the host port only to loopback with `docker run --rm --env-file /protected/aurex.env -p 127.0.0.1:4000:4000 aurex:test`. Stop the container before switching to another local backend.

## Free hosting policy · 14 December 2026

The owner accepts delayed tasks on Render Free. Do not enable a paid plan or use background ping traffic to keep the service awake. Treat schedules as earliest start times. Pending tasks survive sleep in PostgreSQL and the worker checks them when the service starts again. Never depend on this system for time-critical actions.

Use GET /health for process liveness and GET /ready for database readiness. The latter caches its result for 15 seconds and checks the owner and runtime permissions. It exposes no personal data. If readiness fails, review the service deployment and database privileges before retrying. Do not paste logs containing credentials into chat. Disconnect individual companions from Connected devices. Sessions also expire after one hour or when the service restarts.

Runtime audits now cover the API and optional Concord connector. The first scan blocked the release for Drizzle ORM and Zod advisories. The upgrade targets drizzle-orm 0.45.4 and Zod 4.6.7. Require both the audit and integration jobs to pass. Signing, separate encrypted backup custody and physical device tests remain release gates.

## Reviewed external advice

Use only dedicated, verified free accounts without billing. Verify quotas and availability in the project consoles before activation. The app cannot detect an external billing upgrade. Keep the flags off if uncertain. Store GEMINI_API_KEY and GROQ_API_KEY only in Render's AUREX environment. Never paste values into chat or source control. Configure the following nonsecret settings.

    GEMINI_MODEL=gemini-3.1-flash-lite
    GROQ_MODEL=openai/gpt-oss-20b
    AUREX_AI_DAILY_LIMIT=10
    AUREX_FREE_ACCOUNTS_CONFIRMED=true
    AUREX_FREE_AI_ENABLED=true
    AUREX_ADVICE_ENABLED=true

Leave OpenRouter unset. Confirm /ready, unlock the web workspace, expand External AI, review a public question and allow one send. Check usage after each attempt, including fallback. A reservation counts even if the request fails. A single outstanding review expires after one minute or on replacement or restart. Responses are untrusted text with no tools or automatic memory writes. Free-form chat, voice, memory, private business content and companion tokens are excluded. Provider retention can apply. Set both enable flags false and redeploy to stop cloud requests. Rotate by replacing one key at a time, verifying with a public question and revoking the old key in the provider console.

## Temporary conversational AI setting

With reviewed providers configured, AUREX_CLOUD_CHAT_ENABLED=true enables ordinary single-message Gemini chat with Groq fallback on the hosted web and paired Android chat endpoint. Set it false and redeploy to disable. No automatic history, memory, device audio, notes or task attachments are sent to the providers. Replies can be spoken by AUREX Piper. Providers may retain submitted content. Cloud chat and Live no longer filter password-like text. Known AUREX service secrets, bearer tokens and selected key formats are still screened. Single words, amounts and order numbers are accepted. Web chat stays visible across commands within the current view. Changing threads or reloading clears temporary replies. It cannot identify arbitrary unlabeled passwords reliably. Never enter passwords into conversation or dictation. Private browser mode keeps free-form questions on the device and fails closed if unavailable.

### Quota incident, 14 December 2026

Eight synthetic reservations and two normal attempts exhausted the shared ten-attempt budget. The chat handler surfaced a generic 502. Count prior audit rows with a non-null check tag separately, cap deployment and manual checks together at three daily, and reserve ten attempts for user AI including fallback. Both reset at midnight UTC. No records are erased. HTTP 429 includes Retry-After and resetAt for daily chat exhaustion.
