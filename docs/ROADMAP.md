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
