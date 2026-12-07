# Known Limitations

- The MVP detects system Git, Python, and git-filter-repo installations but does not bundle them.
- Windows is prioritized; macOS and Linux builds require platform validation.
- GitHub push expects an existing empty destination repository and does not create repositories.
- Git LFS objects and submodule repositories are not rewritten or transferred.
- Signatures become invalid after hash-changing rewrites.
- ZIP exports omit `.git` and do not preserve repository history.
