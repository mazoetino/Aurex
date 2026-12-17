# AUREX Android 0.3.1 preview · OpenJarvis USB

The PC runs the model. Keep the USB cable attached. Use a trusted test PC and phone. OpenJarvis may log prompts, use configured services and add context. Start with a clean local-only profile and test data. Disconnect internet after setup for an offline check.

1. Install the Android preview APK from the Native previews build for this branch. If the debug signature differs from an existing build, use a separate test device. Uninstalling can erase app data.
2. On Windows follow [OpenJarvis setup](../../tools/private/README.md). Install [Android SDK Platform Tools](https://developer.android.com/tools/releases/platform-tools) and put adb.exe on PATH. Quit Ollama and OpenJarvis before starting.
3. On the phone enable USB debugging temporarily, connect with a data cable and authorize only your trusted PC. This gives that PC powerful debugging privileges. Use one USB device.
4. From the repository root in Windows PowerShell run

   ```powershell
   powershell.exe -NoProfile -File .\tools\private\Start-Private.ps1 -AndroidUsb
   ```

5. Choose **OpenJarvis USB**, unlock and enter the PC's 32 hex characters. Spaces are optional. Never use a hosted AUREX token here. Ask "What is six times seven?" and verify 42. Lock and reopen to verify the fields clear. An incorrect key should give a connection error.
6. Press Enter in the PC terminal to stop. The session also expires after one hour. If interrupted, inspect `adb -d reverse --list` and remove this session's stale mapping with `adb -d reverse --remove tcp:18765`. Disconnect, disable USB debugging and revoke debugging authorizations when finished.

The phone uses 127.0.0.1 port 18765 over adb reverse. The PC bridge accepts up to 1000 single questions per session and one model call at a time. AES-GCM protects each frame and ties replies to request nonces. The PC retains the OpenJarvis bearer token. No hosted fallback, task commands, note access or voice in USB mode. Locking clears the UI and drops pending results. Already submitted work may finish on the PC.

Run `node --test tools/private/android-usb.test.mjs tools/private/openjarvis.test.mjs` for transport tests.
