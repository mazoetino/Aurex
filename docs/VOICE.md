# Voice
Server voice is opt-in with AUREX_VOICE_ENABLED=true. Check the local speech dependencies before enabling. Hosted browser speech uses separate device capabilities.

## Hosted push to talk

Unlock the workspace over HTTPS. Speak replies starts enabled. Use Tap to talk for one English phrase at a time. Allow the microphone and install the en-US speech pack if prompted. The browser must support local recognition. Piper generates synthetic English speech inside the AUREX server for up to 450 characters of each spoken reply. Device AI and memory search answers require a separate confirmation for playback. No cloud speech fallback runs. Use Stop speech to interrupt. Backgrounding the page ends recognition.

“What time is it?”, “Hello” and “Date” run on this device. “Calculate six times seven”, “My tasks”, “My notes”, “Note buy milk” and “Help” draft workspace commands. Review the text before Send. Sent text and replies persist in the hosted database. Voice message file upload is separate. The hosted commands mode does not provide general conversation.

## Foreground wake mode and optional browser reasoning

Choose Listen for “AUREX” on a compatible browser with offline English recognition. While the microphone indicator is visible say “AUREX, what time is it?” as one phrase. Unrelated phrases are ignored. The session ends on a match, cancellation, tab hiding, browser recognition end, or after two minutes. This is foreground dictation with a prefix filter. It cannot unlock the app, verify identity or authorize sensitive actions. Device support varies.

Settings offers a speech rate and optional installed browser model. AUREX checks availability and never triggers a model download for chat. Ordinary questions in this mode are held locally until switching conversations, leaving the page or disabling the option. Built-in commands including typed “my tasks”, “save a note …” and “calculate six times seven” still use the hosted conversation after Send. Browser model output is displayed as text without tool access. A device without a model can use the built-in commands.

Android companion builds with Piper require pairing to the hosted AUREX origin for speech. Only response text is synthesized. Tap to talk requires on-device recognition. Offline command text remains available without speech. Playback stops when the app loses focus. The companion token permits bounded speech synthesis in addition to chat and task access.

## Web Live mode

After unlock, choose Live and Start conversation. AUREX greets you by the owner-provided greeting name using Harare time and a daily question. On supported browsers, offline English recognition resumes after each Piper reply. Ordinary phrases go to the Gemini/Groq single-turn chat service. No previous turns, video or raw microphone audio go to those providers. Avoid speaking credentials. Private browser mode disables external questions in Live. Mutating commands require leaving Live for review.

Use Interrupt to stop speech and listen, Pause to pause the microphone, or End to close. Camera off toggles optional front-camera self-view only. Camera stays on during microphone pauses until disabled. End, tab hiding or the four-minute session limit releases devices. This is turn-based audio with a local mirror, without visual interpretation or simultaneous duplex audio.

## Live follow-ups and optional camera descriptions

Live keeps the last three successful AI exchanges in page memory and clears them on End, timeout or hiding the tab. Each follow-up sends this context to Gemini or Groq. This does not include private memory searches or photos. Each external attempt uses the existing daily allowance.

Select Listen for “AUREX stop” to activate local recognition during playback. Say “AUREX stop” to interrupt and listen again. The Interrupt button remains available. This requires on-device recognition and allows interruption, not simultaneous conversational streams.

For one visual description, enable the camera, select Review a photo, check the frozen preview for sensitive content, and choose Discard or Send this photo to Gemini. The camera stops at capture. Discard leaves the session paused. Sending resumes listening after speech. Gemini may retain the image. The preview is mirrored, the submitted review frame is not. No background uploads, identity matching or tool execution. This requires cloud chat and owner authentication.

### Usage and session update
The fixed four-minute cutoff has been removed. The five-minute workspace inactivity lock still applies. Use a screen control to maintain an active session. The web workspace shows the shared attempt count and local reset time. Provider fallback consumes another attempt. When the daily limit is reached, chat and Live try an already installed browser model. Its reply remains text-only to avoid automatically transmitting device output for speech. No model is downloaded automatically. Without an installed model, commands remain available.
