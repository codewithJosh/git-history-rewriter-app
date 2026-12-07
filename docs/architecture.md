# Architecture

- `src/main`: Electron lifecycle, secure IPC, dialogs, and process orchestration.
- `src/preload`: narrow context-bridged API; the renderer has no Node integration.
- `src/migration-engine`: UI-independent Git, dependency, workspace, verification, and export logic.
- `src/shared`: IPC and domain contracts.
- `src/renderer`: React workflow UI.

Git operations use argument arrays with `shell: false`. User-supplied jobs are limited to explicit validated IPC channels.
