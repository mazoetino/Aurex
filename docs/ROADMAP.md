# Roadmap

## Baseline (2026-12-13)
- GitHub Actions reported success for AUREX CI and Native previews at c21e49e2ad63cb75d32897f283ff09e29003138c (runs 49137229111 and 49137229058). This is not live production verification.
- Authenticated chat, PostgreSQL memory, task orchestration, local speech adapters and native previews are present; verify each acceptance gate against deployed services and actual devices.
- Gemini/Groq routing has durable attempt limits. OpenRouter explicit :free routing added in 381dc3aec933e6798582f3c2303e5beb4d222c1f, regression tests in 0f8637995a6906879f879ed340d7d3492ac2764e. New CI and live provider verification pending. Free-tier eligibility and billing settings must be verified by the account owner; local attempt limits are not a billing guarantee.

## Next acceptance gates
- Confirm current CI and native builds; investigate failures before release.
- Verify actual provider accounts, quota and pricing constraints, voice models and device pairing on Windows/Android.
- Audit scheduling, specialist agents, approvals, audit persistence, SupplyHub read-only API and social management against scope; no external writes without approval.
- Verify deployment, recovery, end-to-end workflows and secure credential handover. No production-ready claim until all gates pass.

## Account-independent executor reliability
- Retain a 30-second idle poll, including after transient database errors and daily quota exhaustion; drain queued work at one-second intervals. No automatic replay of running tasks. Verify in CI and deployed integration tests.

## Offline and integration verification (2026-12-13)
- CI #45 (49142348468): 16/17 tests passed, including offline inference and free OpenRouter routing; PostgreSQL task execution failed because the idle timer prevented immediate wakeup. Fixed wakeup on task submission/resume; rerun pending.
- SupplyHub health transport now injectable; three mock tests cover GET-only, origin restrictions and upstream failure. No live calls or external account changes. Business data endpoints remain unimplemented.
- Local inference uses explicit AUREX_LOCAL_MODEL and loopback Ollama only; actual device performance remains unverified.
