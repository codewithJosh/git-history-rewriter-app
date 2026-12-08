# Known Limitations

- Git, Python, and git-filter-repo are not bundled; the installed app requires them on `PATH`. Missing dependencies are detected, migration is blocked, and setup instructions are shown.
- Windows is prioritized; macOS and Linux builds require platform validation.
- GitHub push uses the configured Git credential helper (including Git Credential Manager or GitHub CLI helpers); it expects an existing repository and does not create repositories.
- Pushing to a non-empty destination requires a separate destructive force-push confirmation and mirrors refs, which can delete destination-only refs.
- Git LFS objects and submodule repositories are not rewritten or transferred.
- Signatures become invalid after hash-changing rewrites.
- ZIP exports omit `.git` and do not preserve repository history.
- The local Linux/WSL environment cannot execute the Windows installer because Wine is unavailable. The native Windows Actions workflow successfully built, installed, launched, and uploaded the installer in [run 47731736727](https://github.com/devDacs/git-history-rewriter-app/actions/runs/47731736727); repeat that validation for subsequent changes before release.
