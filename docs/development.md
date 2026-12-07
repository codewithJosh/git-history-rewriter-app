# Development

Install Git, Python 3, and `git-filter-repo` before running tests. Missing Git rewrite tooling fails integration tests explicitly; it is not mocked or silently skipped.

Run `npm install`, then `npm run dev`. Vitest includes validation and real temporary-repository tests:

```bash
npm test
npm run test:integration
npm run build
npm run dist -- --win
```

`npm run dist -- --win` must run on Windows (or on a Wine-equipped Linux host) to generate an NSIS installer. The `.github/workflows/windows-release.yml` workflow is the release validation path: it runs the real Git tests, builds the installer, installs it silently, launches the installed executable, and uploads the verified installer artifact.

The app does not bundle Git, Python, or `git-filter-repo`. All three are discovered from the installed process's `PATH`; missing tools prevent migration and are shown with installation instructions. GitHub operations use Git's configured credential helpers, not an app-managed token store.
