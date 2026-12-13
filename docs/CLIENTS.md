# Client implementation contracts
Windows: lightweight Tauri UI, separate standard-user bridge, signed expiring jobs, replay protection, explicit operation allowlist and emergency stop. Android: Kotlin Compose, secure pairing, push-to-talk, approvals and task status. Neither client is implemented by this document.
Voice: provider interface exists; streaming, transcription, synthesis and audio permissions remain to implement.
SupplyHub: dedicated authenticated API, read-only initial scope; never access its database directly.
