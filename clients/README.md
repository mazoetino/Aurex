# Device clients
Windows bridge currently exposes signed system information and uptime operations only. It is a library, not a connected desktop application. Replay protection is in-memory and resets on restart. Use unique per-device secrets; no arbitrary shell execution.
Android and Windows graphical clients are not yet implemented. Both can use the authenticated REST chat API once deployed. Native secure credential storage, pairing, microphone permission handling and device integration remain required.
