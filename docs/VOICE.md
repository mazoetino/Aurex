# Voice
Enable with AUREX_VOICE_ENABLED=true, AUREX_TOKEN, OPENAI_API_KEY, OPENAI_MODEL, OPENAI_STT_MODEL, OPENAI_TTS_MODEL and AUREX_VOICE_NAME. Use provider-supported model and voice names. POST /api/v1/voice/chat with bearer authentication and JSON containing base64 audio and mimeType (audio/wav, audio/mpeg, audio/webm or audio/mp4). Maximum decoded input 5 MiB. Returns transcript, reply, base64 MP3 and syntheticVoice=true. Clients must disclose synthetic speech and request microphone consent. Audio and transcript are sent to the configured provider; this route does not store them locally. This is turn-based, stateless voice, not streaming or device control. One request at a time per process; no monetary cap. Enable only after testing and configuring provider spending controls. No live provider verification yet.

## Hosted push to talk

Unlock the workspace over HTTPS. Enable Speak replies and use Tap to talk for one English phrase at a time. Allow the microphone and install the en-US speech pack if prompted. The browser must support local recognition and have a local English playback voice. No cloud speech fallback runs. Use Stop speech to interrupt. Backgrounding the page ends recognition.

“What time is it?”, “Hello” and “Date” run on this device. “Calculate six times seven”, “My tasks”, “My notes”, “Note buy milk” and “Help” draft workspace commands. Review the text before Send. Sent text and replies persist in the hosted database. Voice message file upload is separate. The hosted commands mode does not provide general conversation.
