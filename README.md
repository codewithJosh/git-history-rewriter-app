# Git History Rewriter

A local-first Electron application for inspecting and selectively rewriting Git commit identities.

## Implemented MVP

- Secure Electron shell with context isolation and a typed preload API.
- Local repository and GitHub clone source selection.
- Real Git inspection for branches, tags, identities, LFS, submodules, signatures, and size.
- Identity mapping for author and committer fields.
- Preserve, cutoff, or rewrite-all date modes.
- Real `git-filter-repo` rewriting in a disposable clone.
- `git fsck` and bundle verification.
- Git bundle and project ZIP export.
- Optional push to an empty GitHub destination with explicit force confirmation.

## Requirements

Install and restart the application after installing:

- Git
- Python 3
- `git-filter-repo`

Windows:

```powershell
py -m pip install --user git-filter-repo
```

Linux:

```bash
python3 -m pip install --user git-filter-repo
```

## Development

```bash
npm install
npm run dev
npm test
npm run build
npm run dist
```

The Windows NSIS installer is written to `release/`.

## Safety

The original repository is never rewritten in place. Rewriting changes commit hashes, invalidates signatures, and does not rewrite submodule repositories. ZIP exports omit `.git` and therefore do not preserve history.
