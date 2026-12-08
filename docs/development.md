# Development

Install Git, Python 3, and `git-filter-repo` before running tests. Missing Git rewrite tooling fails integration tests explicitly; it is not mocked or silently skipped.

Run `npm install`, then `npm run dev`. Vitest includes validation and real temporary-repository tests:

```bash
npm test
npm run test:integration
npm run build
npm run dist:win
```

`npm run dist:win` generates an NSIS installer on Windows (or on a Wine-equipped Linux host). The `.github/workflows/windows-release.yml` workflow is the release validation path: it runs the real Git tests, builds the installer, installs it silently into a runner-temp directory, launches the discovered executable, and uploads the verified installer artifact. Successful install/startup validation was recorded in [Actions run 47731736727](https://github.com/devDacs/git-history-rewriter-app/actions/runs/47731736727).

The app does not bundle Git, Python, or `git-filter-repo`. All three are discovered from the installed process's `PATH`; missing tools prevent migration and are shown with installation instructions. GitHub operations use Git's configured credential helpers, not an app-managed token store.
