# Contributing

## Setup

Use Git, Node from [`.node-version`](.node-version) and pnpm from [`package.json`](package.json).
The toolchain is [Vite+](https://github.com/voidzero-dev/vite-plus) (`vp`).

```
pnpm install --frozen-lockfile
pnpm exec vp config --no-agent   # installs the git hooks from .vite-hooks
```

Keep the hook install explicit: the published package has no install
lifecycle.

## Verify

```
pnpm exec vp run verify    # full gate
pnpm exec vp check --fix   # format and lint
```

Checks are parity-locked: read [parity/README.md](parity/README.md) before
changing a check's behavior.

## Pull requests

Use Conventional Commits. `main` requires green CI and signed commits.
