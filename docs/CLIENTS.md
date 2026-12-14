# Client implementation contracts
Windows: lightweight Tauri UI, separate standard-user bridge, signed expiring jobs, replay protection, explicit operation allowlist and emergency stop. Android: Kotlin Compose, secure pairing, push-to-talk, approvals and task status. Neither client is implemented by this document.
Voice: provider interface exists; streaming, transcription, synthesis and audio permissions remain to implement.
SupplyHub: dedicated authenticated API, read-only initial scope; never access its database directly.

## Android preview acceptance

Android 11 and later require a strong enrolled biometric or device credential to open the companion. This authenticates the device user only. The companion token remains mandatory for workspace calls. Older versions retain token authentication. Leaving the activity clears the pairing fields. Keep the trusted origin and one-hour token ready before pairing. Use a dedicated test device with a screen lock.

On Android 12 or later with on-device recognition, enable Speak replies, tap Tap to talk, grant microphone permission and tap again. Try Hello and What time is it offline. Confirm Stop speech, interruption, backgrounding, denied permissions and no offline language pack. Review dictated text before sending. Test /calc 6 * 7 with the companion token. Confirm the owner can revoke the token and the next request fails. No background microphone, biometric template, camera access or permanent pairing is requested.

## Hosted connection update

Windows previews built from this revision offer the hosted workspace at https://aurex-assistant.onrender.com/ without requiring a local server. The local option remains separate. No remote Tauri command privileges are configured. The Android preview pre-fills the hosted origin. Use only a companion token there. Mobile users can also open the hosted web app in a supported browser.

## Owner device acceptance

Open Device check under Workspace tools on mobile or in the desktop sidebar. Check capabilities reads browser support without opening the camera or microphone. Play test phrase must produce audible English speech. Test microphone requests local recognition and compares one utterance with “good morning”. Stop test must end capture. A mismatch must never populate the composer. Check that tab hiding also ends capture. These tests do not authenticate the owner.

For Android release signing, use the unsigned release artifact and its independently verified SHA-256. On a trusted Linux signing workstation with Node 22 and Android SDK apksigner on PATH, run the following command with local shell variables. Use an existing owner-controlled Android signing identity. The public certificate fingerprint must be 64 hexadecimal characters with no separators. Enter passwords only at the local signing prompt.

    node tools/release/sign-android.mjs app-release-unsigned.apk "$EXPECTED_SHA256" "$KEYSTORE_PATH" "$KEY_ALIAS" "$CERTIFICATE_SHA256" AUREX-signed.apk

For Windows use a trusted code-signing certificate in the current user's personal store. The PowerShell tool requires a new destination and rejects a mismatched input digest or untrusted signature.

    .\tools\release\Sign-Windows.ps1 -Installer $InstallerPath -ExpectedHash $ExpectedSHA256 -Thumbprint $CertificateThumbprint -Destination $OutputPath

These tools do not issue certificates or upload private keys. The Windows helper signs only the outer installer and does not timestamp it. Validate publisher, signature, launch, update and rollback separately before distribution.

## Free personal signing on the owner's PC

Use PowerShell in the repo root with Node 22, JDK 17, Android SDK Build Tools and OpenSSH with ssh-keygen -Y support. Use a private, unsynced folder outside the checkout. Generate once only. Stop if keys already exist. Enter unique password-manager passphrases at the interactive prompts. Keep encrypted offline recovery copies and store passphrases separately. Never commit or upload keys. Losing the Android identity can prevent upgrades.

    $keys = Join-Path $env:LOCALAPPDATA 'AurexSigning'
    New-Item -ItemType Directory -Path $keys -ErrorAction Stop
    keytool -genkeypair -storetype PKCS12 -keystore "$keys\android.p12" -alias aurex -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=AUREX Owner"
    keytool -list -v -keystore "$keys\android.p12" -alias aurex
    ssh-keygen -t ed25519 -f "$keys\aurex-windows-key"

Save the Android SHA256 certificate fingerprint without separators and an independent trusted copy of aurex-windows-key.pub. Keep the SSH key dedicated to releases. Verify the source run and hashes independently before signing. Set the SDK path to the installed trusted version and use the matching artifact hashes.

    $env:AUREX_APKSIGNER_JAR = Read-Host 'Full SDK build-tools version folder path including lib\apksigner.jar'
    $pin = (Read-Host 'Saved Android SHA256 fingerprint').Replace(':','')
    $apkHash = Read-Host 'Expected unsigned APK SHA256'
    node tools/release/sign-android.mjs app-release-unsigned.apk $apkHash "$keys\android.p12" aurex $pin AUREX-signed.apk
    $exeHash = Read-Host 'Expected Windows installer SHA256'
    node tools/release/private-windows.mjs sign installer.exe $exeHash "$keys\aurex-windows-key"
    node tools/release/private-windows.mjs verify installer.exe $exeHash "$keys\aurex-windows-key.pub"

Replace installer.exe with the actual filename. Keep its .sig alongside it. Verify with the separately trusted public key before each installation. Stop on any error. The detached signature authenticates the installer digest for personal use. It does not establish public Authenticode trust or remove SmartScreen warnings. Never override security warnings. The trusted publisher workflow above remains separate.
