# Security

Electron uses context isolation, disabled Node integration, sandboxing, restrictive external-link handling, and typed IPC validation. Repository URLs accept only HTTPS/HTTP GitHub URLs or GitHub SSH URLs. No arbitrary command IPC is exposed.

The process environment disables Git terminal prompts. Credentials remain in Git Credential Manager or the user's GitHub CLI/Git configuration and are not persisted by the application.
