# Client implementation contracts
Windows: lightweight Tauri UI, separate standard-user bridge, signed expiring jobs, replay protection, explicit operation allowlist and emergency stop. Android: Kotlin Compose, secure pairing, push-to-talk, approvals and task status. Neither client is implemented by this document.
Voice: provider interface exists; streaming, transcription, synthesis and audio permissions remain to implement.
SupplyHub: dedicated authenticated API, read-only initial scope; never access its database directly.

## Android preview acceptance

Android 11 and later require a strong enrolled biometric or device credential to open the companion. This authenticates the device user only. The companion token remains mandatory for workspace calls. Older versions retain token authentication. Leaving the activity clears the pairing fields. Keep the trusted origin and one-hour token ready before pairing. Use a dedicated test device with a screen lock.

On Android 12 or later with on-device recognition, enable Speak replies, tap Tap to talk, grant microphone permission and tap again. Try Hello and What time is it offline. Confirm Stop speech, interruption, backgrounding, denied permissions and no offline language pack. Review dictated text before sending. Test /calc 6 * 7 with the companion token. Confirm the owner can revoke the token and the next request fails. No background microphone, biometric template, camera access or permanent pairing is requested.

## Hosted connection update

Windows previews built from this revision offer the hosted workspace at https://aurex-assistant.onrender.com/ without requiring a local server. The local option remains separate. No remote Tauri command privileges are configured. The Android preview pre-fills the hosted origin. Use only a companion token there. Mobile users can also open the hosted web app in a supported browser.
