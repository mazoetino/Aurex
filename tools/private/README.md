# AUREX Private for Windows

Use a normal Windows account with Node.js 22 or newer and an updated Ollama installation. Extract the archive. Open Windows PowerShell in the folder and run `.\Start-Private.ps1`. Respect local script signing policy. Do not disable Windows security controls.

The first run downloads qwen2.5:0.5b if missing. After that, disconnect the network for stronger isolation. The launcher requests cloud-disabled Ollama on 127.0.0.1 port 11439. Only this terminal session uses that port. Local software can also reach it, so use a trusted machine. Allow several minutes for the first answer on low-memory computers.

Use /note followed by text to save a note. Use /notes to list notes and /exit to close. Notes are encrypted under %LOCALAPPDATA%\AurexPrivate with a key protected by Windows DPAPI for the current user. Keep both files and the Windows profile together. Up to three relevant notes and the previous exchange can inform replies. Ordinary chat is held in memory. The terminal may retain output in scrollback.

Default mode does not use hosted chat. There is no automatic external fallback. The hosted workspace is separate and stores conversations on Neon. Small models can produce inaccurate answers. Verify important decisions.

## Voice

Use Windows PowerShell 5.1. Install the Windows speech components for your language and allow desktop microphone access. Enter /listen, speak one phrase after the prompt, then check the transcript. Type y to send it only to the local model and hear its reply. Other answers discard the phrase. No permanent listening or wake word is enabled. A silent microphone times out. Recognition has a 30-second process limit.

Use /voice on to read answers to typed prompts or /voice off to mute. A confirmed /listen request re-enables spoken replies. The first 900 characters are spoken. Use headphones for privacy. The script uses Windows System.Speech, not the browser or a cloud speech API. No microphone recording is written to disk by AUREX. Test without microphone access using .\Speech.ps1 -Mode test.

## Optional outbound comparison
Close the old private terminal first. Use the same Windows user to keep access to your encrypted notes. Start-Private.ps1 without arguments stays private. For a comparison, create a one-hour companion token under Connected devices in the unlocked hosted workspace. This token also grants companion chat, playback and task access. Never use the owner token. Run .\Start-Private.ps1 -Bridge and paste the companion token only at the masked prompt. The launcher retains the token in process memory until exit. No inbound listener is added.

Use /compare What is six times seven? and review the exact question before confirming. Only the question is sent to the hosted AUREX chat endpoint and its providers. Never submit sensitive information. Qwen answers separately and compares excerpts locally. Responses do not execute tools or create notes. After independent verification, enter /note followed by a correction in your own words. /notes lists numbered notes, /forget NUMBER requires confirmation. /disconnect stops further requests. Exit and revoke the companion session to invalidate the token. No direct ChatGPT session access or model weight training is provided.

Low-memory profile uses 512 context tokens, 96 generated tokens, two threads and a 300-second timeout. Up to three relevant note excerpts and a short prior exchange provide context.

## OpenJarvis preview on Windows

Install [OpenJarvis](https://github.com/open-jarvis/OpenJarvis#installation) with its server dependencies. Check that `jarvis.exe serve --help`, Node 22+ and Ollama are available in a fresh Windows PowerShell session. Use a clean OpenJarvis profile with default local Ollama settings, no connected accounts, scheduled jobs or cloud providers. Exit the Ollama tray app and any existing local servers first.

From the repository root run:

```powershell
powershell.exe -NoProfile -File .\tools\private\Start-Private.ps1 -OpenJarvis
```

The launcher starts Ollama on loopback port 11434, downloads qwen2.5:0.5b if needed, and launches OpenJarvis on loopback port 8765 with a per-run key and the simple agent. It checks /v1/models before opening chat. Ask a harmless question such as "What is 6 times 7?" and check for 42. Enter /exit and verify both ports close. If startup fails, check available RAM and the server console. On 4 GB systems close other apps first.

This mode sends one typed question per request with a 96-token reply budget. It does not load the AUREX note key, run voice commands or accept -Bridge. OpenJarvis has its own configuration and may store traces, add context or run services. Use test data and disconnect after setup for offline testing. Do not expose these ports. The client has no hosted fallback.

Run `node --test tools/private/openjarvis.test.mjs` for local HTTP contract tests. These do not require an installed model.

## Offline learning on small PCs

Close any running private session. Extract the package into a fresh folder and keep your existing Windows profile. Double-click Memory-Only.cmd to skip Ollama entirely. Start-AUREX.cmd also enables Qwen. Both launchers respect Windows script policy. Do not run more than one private session. Keep the old application folder until the upgrade works.

- /teach name = Tino
- /teach 7d project = Compare supplier delivery costs
- /recall project
- /lessons
- /unlearn project

Lesson topics are case-insensitive. A new lesson defaults to 30 days. Choose 1–365 days. Repeating an identical value keeps its expiry. Replacing a lesson requires confirmation. Expired lessons are filtered and purged on startup or the next command. Ordinary /note entries do not expire. The assistant uses the device clock for greetings. Type hello or who am I? after teaching your name.

Explicit recall, greetings, calculator and saved notes work without inference. General reasoning needs Qwen. Relevant lessons and notes can inform local replies. Only /compare can ask the hosted provider, in Bridge mode with your approval. This feature uses retrieval, not model training. No lessons are imported from the web workspace or OpenJarvis. Never save secrets.

The extra lessons.aes file uses authenticated encryption under the Windows profile key. Preserve memory.key, memory.aes and lessons.aes with your Windows profile. Losing access to that profile can prevent recovery. If memory fails to open, leave all files in place. The launcher refuses to replace a missing key when encrypted data exists.

## Personal lessons and optional camera

Place a private My-Lessons.json beside private.mjs. Its format is an array of [topic, value, days] rows. Use /import to preview the additions in your terminal and y to approve them. Only missing topics are added. The original file and ZIP remain readable outside the encrypted store. Protect them and remove unwanted copies. Do not publish your pack. The terminal scrollback may retain private text. The model weights never change.

For local greeting checks, extract the Windows x64 camera artifact into camera beside private.mjs. Keep its _internal folder intact. Use /face enroll and consent before enabling the camera. Enroll only yourself, alone. With good lighting and an unobstructed face, press Space three times, turning slightly between samples. The camera preview remains visible. Escape cancels. Use /face check for two samples or /face forget to remove owner-face.aes. The template stays under the current profile encryption key until removed. Do not share the key or template.

The detector and recognizer run locally. Only temporary feature vectors pass to the assistant. Frames are not saved. Similarity checks can fail, match an impostor or accept a photograph. This experimental feature has no liveness check. It is only a greeting and does not control access. Lock Windows when away. It cannot authenticate a login, unlock memory, grant access or approve any operation. No background camera use. No third-party identity lookup.
