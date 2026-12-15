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
