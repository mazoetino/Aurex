# Persistent conversations
Single-owner bearer authentication uses the same environment configuration as WORKSPACE.md. Create a conversation with POST /api/v1/conversations {title}; list with GET /api/v1/conversations; retrieve recent messages with GET /api/v1/conversations/:id/messages; send a message with POST /api/v1/conversations/:id/chat {message}. The latest 20 stored messages are sent to the configured AI provider; successful exchanges are stored transactionally. This is bounded conversation history, not semantic long-term memory. Provider processing sends conversation content externally. No automatic tool execution. Single-process concurrency guard only; distributed locking, stable message sequencing, pagination, retention/deletion controls and database integration tests are required before production. Set OPENAI_API_KEY and OPENAI_MODEL securely. Never commit credentials.

## Owner entries

Open My memory after owner unlock on a migrated workspace. Select a category and provenance, enter a topic and detail, set retention and check consent. Use a personal entry with topic "Preferred greeting name" and provenance "Provided by me" to personalize the next unlock. Search with an empty query to inspect all active entries. Export writes an unencrypted JSON download. Keep it private. Forget confirms removal of one active entry. Existing conversations, backups and identifier-only audit events are separate.

The owner can hold up to 500 active topics with 1–365 days of retention. Working entries last one day. Duplicate saves keep their existing expiry. Corrections require the current revision and reset retention. Search matches words and favors owner claims among equal matches. It does not claim verification or semantic equivalence. Expired entries are excluded and removed on the next valid search or edit.

Review outcomes compares recent task statuses and highlights repeated failures, decision topics with no matching owner-provided outcome and research entries older than 30 days. Record outcomes using the same topic as the corresponding decision. Suggestions cannot grant privileges or execute actions.

## Encrypted personal backup

In My memory enter a new password of at least 16 characters from a password manager and choose Download encrypted backup. The browser encrypts active memory entries locally with AES-256-GCM, a random salt and nonce, and PBKDF2-SHA256 with 600,000 iterations. Keep the password and the .aurex file separately. Loss of the password cannot be reversed.

Open the file with Preview locally and check a known entry. Review draft copies an active item into the form. Inspect provenance, content and retention before consenting. The form rounds remaining days up to a whole day. Saving is explicit. The preview hides expired entries. Backups remain independent copies until you remove them. No conversations, task history, device credentials or full database are included. JSON export remains unencrypted.

Search now matches selected related terms such as inventory and stock. Exact topic matches receive more weight than related vocabulary. Provenance remains unchanged.

### Google Drive personal archive

After successful local preview, upload only the encrypted .aurex file to an owner-only, unshared Drive folder. Download a fresh copy and preview locally again before relying on it. Keep a separate encrypted offline copy. Keep passwords, keys and plaintext exports outside Drive. This is manual memory recovery only. Automated database backup and a full production restore drill remain pending.
