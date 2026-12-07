# Known Limitations

- Git, Python, and git-filter-repo are not bundled; the installed app requires them on `PATH`. Missing dependencies are detected, migration is blocked, and setup instructions are shown.
- Windows is prioritized; macOS and Linux builds require platform validation.
- GitHub push uses the configured Git credential helper (including Git Credential Manager or GitHub CLI helpers); it expects an existing repository and does not create repositories.
- Pushing to a non-empty destination requires a separate destructive force-push confirmation and mirrors refs, which can delete destination-only refs.
- Git LFS objects and submodule repositories are not rewritten or transferred.
- Signatures become invalid after hash-changing rewrites.
- ZIP exports omit `.git` and do not preserve repository history.
- Windows installer generation and installed-app startup have not been executed in this Linux/WSL environment; use the Windows CI workflow before release.
