# Development

Run `npm install`, then `npm run dev`. Vitest includes validation and real temporary-repository tests:

```bash
npm test
npm run build
npm run dist
```

Git integration tests skip rewrite assertions only when `git-filter-repo` is unavailable; they never replace the missing tool with mocked Git operations.
