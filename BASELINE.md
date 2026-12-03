# Offline test baseline

Command

```text
python3 scripts/run_offline_tests.py
```

Output

```text
suite | status | detail
vitest unit | SKIPPED | node_modules not installed
typecheck | SKIPPED | node_modules not installed
Playwright e2e | SKIPPED | needs browser + local server, not offline-only
unittest (scripts) | PASS | 3 tests
```

Exit code `0`.

- Vitest unit tests were not verified in this run because `node_modules` was absent.
- Type checking was not verified in this run because `node_modules` was absent.
- Playwright e2e tests were not verified in this run because they need a browser and a local server.
