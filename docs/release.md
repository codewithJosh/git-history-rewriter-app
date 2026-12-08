# Release Engineering

## Prepare a stable or prerelease

Set `package.json` to the intended semantic version without creating a tag:

```bash
npm version 0.2.0 --no-git-tag-version
git add package.json package-lock.json
git commit -m "chore(release): prepare v0.2.0"
git push origin main
git tag v0.2.0
git push origin v0.2.0
```

Prerelease tags use SemVer suffixes:

```bash
git tag v0.2.0-alpha.1
git push origin v0.2.0-alpha.1
```

Supported prerelease formats include `-alpha.N`, `-beta.N`, and `-rc.N`. The workflow also detects other valid SemVer prereleases conservatively.

## Manual dispatch

Use GitHub Actions -> Windows release -> Run workflow and provide an existing tag. Manual dispatch never creates or moves tags.

## Version and source safeguards

The workflow rejects mismatched package/tag versions, invalid SemVer, missing tags, commits not reachable from `main`, and existing published releases. The release job creates or safely recovers only a draft.

Release comparison uses SemVer-aware Git tag selection:

- Stable releases compare with the latest lower stable release.
- Prereleases compare with the latest lower prerelease in the same major/minor/patch line.
- An initial release uses no previous release baseline.

## Generated assets

Verified public assets are:

- `Git History Rewriter-Setup-<version>.exe`
- `Git History Rewriter-Portable-<version>.exe`
- `SHA256SUMS.txt`
- `build-metadata.json`

The installer is a per-user, one-click NSIS installer. The portable executable is produced by electron-builder's `portable` target and is tested without installation.

## Verify downloads

On Windows PowerShell:

```powershell
Get-FileHash ".\Git History Rewriter-Setup-0.2.0.exe" -Algorithm SHA256
Get-Content ".\SHA256SUMS.txt"
```

Use the matching filename and compare the SHA-256 value with `SHA256SUMS.txt`.

## Publish a draft

The workflow never publishes automatically. In GitHub Releases, open the draft, review release notes and assets, and choose Publish release. Publishing a prerelease marks it as prerelease; stable drafts remain normal releases.

## Recover failed or rerun releases

Rerun the same tag from GitHub Actions or dispatch it manually. Existing draft releases are reused only after draft status and final asset validation. Published releases are never deleted or modified. A partially uploaded draft is repaired by removing only verified public asset names and uploading the newly verified set.

If building fails, preserve and inspect the 30-day diagnostic artifacts or the job logs. The workflow will not create a draft until source, packaging, installer, portable, checksum, and metadata gates complete successfully.

## Troubleshooting

- Installer test: verify the per-user directory under `%LOCALAPPDATA%\Programs\Git History Rewriter\`, and inspect installer-test logs.
- Portable test: rerun on Windows and inspect the portable-test logs.
- Missing Git test dependency: install `git-filter-repo` for local integration tests.
- Main ancestry failure: merge the release commit into `main` before tagging; do not force-move a release tag.
