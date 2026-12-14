# AUREX acceptance gates

The current [deployment and test report](OPERATIONS.md) supersedes earlier build notes.

- Verified automated checks cover PostgreSQL memory, scheduled calculation wakeups, audit events, persisted pause, recovery, private model inference, synthetic-only cloud boundaries, read-only Concord fixtures, web pairing and task management.
- Keep the hosted worker limited to calculations and keep all user input out of external model providers. Run private inference and notes on the user's own device. Keep Concord access separate, read-only and opt-in.
- Test Windows DPAPI and installation on the intended PC, physical Android pairing, model resource usage and microphone input. Exercise Whisper.cpp and Piper with approved local models.
- Verify Concord organization authorization and exact available summary tools. Do not enable subject records, paid actions or writes.
- Complete release signing, trusted updates, private monitoring, encrypted backup retention and a restore rehearsal before production. Keep SupplyHub infrastructure isolated. Do not enable billing or privileged operations.

## Advanced intelligence work queue · 14 December 2026

Baseline 1d341d6 passed Actions 49159864885 and was deployed to Render. Windows synthetic speech passed in 49159023455. Physical devices remain unverified. Record exact CI and deployment revisions separately.

1. Owner memory and review interface. Verify isolated migrations, conflict and stale edits, expiry, export and cross-owner denial. Follow with encrypted fields, independent expiry sweeps, semantic retrieval and consented outcome journal with inspectable proposals.
2. Evidence-backed research. Add persistent priority, dependency and retry scheduling, cancellation and approval expiry. Test duplicate sources, stale claims, content injection, escalation, agent disagreement and read-only business recommendations using fixtures.
3. Verified context. Test authentication, idle lock, revocation and owner-only preferences before showing greetings. Add real orb states, notifications and accessible research, approvals and settings views.
4. Android and Windows. Verify foreground local speech, interruptions, explicit wake mode, platform biometrics, visible camera and OCR adapters. Then test offline sync, boot restrictions, thermal limits, power and permission revocation on hardware. No covert capture or privileged provisioning.
5. Release gates. Verify CI and dependency scans, installation, signing, rollback, cost caps, backup retention and isolated restores. Keep cloud reasoning synthetic only. Require organization consent for Concord and owner approval for sensitive operations.

## Evidence ledger · 14 December 2026

| Revision | Evidence | Remaining acceptance |
| --- | --- | --- |
| fdec11c | CI 49231069766 passed migration, ownership, restart, duplicate, expiry and revision checks | Dedicated hosted schema remains at migration 0001. Apply 0002 and narrowly scoped runtime privileges only after authorization. |
| 4e484b7 | CI 49231343417 tested correction, export and deletion in Chromium. Private AI 49231343442 passed model and synthetic speech checks. 24 selectable roles share the same inference path. | Test real inputs only on local devices. No fingerprint or voice identification from a personal greeting. |
| 289c2ed | CI 49231501313 passed. Windows packaging job 151456297860 and Android build, lint and debug signature job 151456297416 passed in 49231501219. | Physical authentication, pairing, interruption, offline voices, microphone and release signing remain open. |
| bb0883b | CI 49231721124 passed scheduling order, duplicate submissions, prerequisite success and failure propagation. | No automatic repeat of unknown provider outcomes. Add policy-specific retry and approval handling. |
| fa504c6 | CI 49231909119 passed review proposals and readiness gating. | Outcome review is computed on demand. It does not retrain models or autonomously collect owner activity. |
| ab2f77b | Camera preview, local barcode detector adapter and orb state changes. See Actions 49232045177. | Simulated video and detector checks are separate from real optical performance. OCR, scene analysis and face enrollment remain open. |

The restore drill now includes a synthetic knowledge row and migration history. Validate against the CI run for this revision. No production backup was downloaded.

## Hosted workspace milestones

- Owner memory migration 0002 applied to the dedicated AUREX database with owner approval. The runtime readiness query returned true. Schema creation, table truncation and audit deletion remained denied. Commit 8834909 went live on Render and passed startup checks.
- 35c1ebb Windows hosted launcher and Android default origin passed native workflow 49236509866. Installation, platform authentication and hardware acceptance are pending.
- 1ee7e25 new responsive workspace, desktop and mobile screenshot artifacts and specialist directory passed 49236819187.
- 96814b6 passed 49237015112 with simulated off-device request checks, installed model stub and foreground wake phrase. A real browser model and hardware speech remain unverified.
- 0aab43e adds greeting refresh and memory recall with source labels. Research uses only fixed public Zimbabwe World Bank queries for three indicators. Studies are owner-initiated, can run later and cannot perform business actions. The 24-hour success window suppresses duplicate reports. A source failure produces no finding. Cross-source validation, broader proactive discovery and automatic recurring reviews are still open.

## Release checks and hosting decision

On 14 December 2026 the owner accepted delayed work on the free Render service. No periodic keep-alive traffic or billing changes. c365b93 passed 49237529082 including one real public connectivity indicator retrieval from CI. eee2032 was withheld after runtime audits found high severity issues. 47cdb61 upgraded Drizzle and Zod. 74de453 passed CI 49239346376 with 36 application tests, two Concord fixture tests, clean runtime audits, Chromium at two widths, isolated encrypted recovery, container restart with a delayed task, companion expiry and duplicate suppression. Render reported 74de453 live with workspace startup checks passed.

Run tools/ops/hosted-smoke.mjs manually after a deployment or dispatch CI to check the hosted service without any credentials. A passing result verifies only public readiness and denial boundaries. Full acceptance still requires authenticated hardware testing, owner-controlled signing keys, backup custody and a separate operational recovery rehearsal. Keep the preview designation until those and the remaining feature gates pass.

## Native and recovery checks

- Offline speech job 49243050302 passed real Piper, FFmpeg and whisper.cpp with a synthetic phrase at a92de12. Physical microphones and speakers remain unverified.
- Native run 49243244288 passed Windows silent installation and Android debug and release builds at 08f0503. The Android signer check passed with a disposable identity and rejected an unexpected signer. Owner signing and physical device acceptance remain open.
- CI 49243244412 passed the isolated encrypted recovery drill including moved archives, incorrect keys, corrupted archives and refusal to overwrite. Owner backup custody and an operational restore remain open.

## Phase 1 deployment · 14 December 2026

2f9605e introduced encrypted browser backups and related-term recall. 3ecd523 added browser device diagnostics. CI 49288006249 passed 37 application tests, two Concord fixture tests, phone and desktop browser checks, restart checks, encrypted restore checks and runtime dependency audits. Render reported 3ecd523 live. The device check uses synthetic recognition in CI. Run it on the target hardware for microphone and speaker acceptance. Encrypted personal exports do not replace server backups. Release identity, physical device, source authorization and operational recovery checks remain open. Multi-host work is deferred.

### Owner settings, 14 December 2026

Prepare local owner signing and manual encrypted memory backups to private Google Drive. Device key generation, Drive round trip and hardware verification are outstanding. Gemini and Groq remain synthetic-only until local privacy filtering, explicit consent for each outbound message and server enforcement pass tests. Exclude private memory, credentials, personal identifiers, business records and raw audio. No automatic cloud fallback for owner content.

### Native acceptance record, 14 December 2026

Source a2a973c. GitHub run 49290809915 built both previews and exercised Windows silent installation and Android signature verification. Downloaded ZIP digests matched GitHub metadata. Extracted SHA-256 values follow.

- AUREX_0.1.0_x64-setup.exe `30d42ec83bd0db4b2dd149e99c84d0b6ead1566e2d07c563ebb2ee76daf55ecc`
- app-debug.apk (AUREX-Android-preview.apk) `1d2b0e7fb3b80f949775e2f3bd13316bf5e342d382a9324549e22fbbbba9ce59`

Run 49290809886 passed 37 tests plus two Concord fixture tests, dependency checks, database recovery, restart and browser checks at 390 and 1280 pixels. Owner signing, physical installations, authenticated live pairing, microphone and playback remain unverified. Use synthetic data for preview testing. Public smoke checks run separately.

### Reviewed advice, 14 December 2026

Owner-only web panel and fixed public questions for Gemini and Groq. Local mocked tests cover fallback, denied companion access, consent, expiry, field injection and replay. Provider keys absent on Render at inspection. Real provider calls, physical devices and production signing remain pending. No unrestricted external conversation.

Render reported aa29d5c live on 14 December 2026 following GitHub run 49303490141 with 39 application tests and two Concord fixture tests passing. Web controls deployed with external requests disabled pending dedicated free-provider credentials and verification.
