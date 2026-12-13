# AUREX acceptance gates

The current [deployment and test report](OPERATIONS.md) supersedes earlier build notes.

- Verified automated checks cover PostgreSQL memory, scheduled calculation wakeups, audit events, persisted pause, recovery, private model inference, synthetic-only cloud boundaries, read-only Concord fixtures, web pairing and task management.
- Keep the hosted worker limited to calculations and keep all user input out of external model providers. Run private inference and notes on the user's own device. Keep Concord access separate, read-only and opt-in.
- Test Windows DPAPI and installation on the intended PC, physical Android pairing, model resource usage and microphone input. Exercise Whisper.cpp and Piper with approved local models.
- Verify Concord organization authorization and exact available summary tools. Do not enable subject records, paid actions or writes.
- Complete release signing, trusted updates, private monitoring, encrypted backup retention and a restore rehearsal before production. Keep SupplyHub infrastructure isolated. Do not enable billing or privileged operations.
