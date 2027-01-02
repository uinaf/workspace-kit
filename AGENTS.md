# AGENTS.md

Keep policy, workspace composition and machine-global state with consumers.
[The convention](docs/convention.md) ships on npm and `init` points to it.

## Hard rules

- **This repo is public.** Code, fixtures, docs, commits, and issues stay
  generic: no consumer workspace, person, brand, employer, hostname, or
  private path. Fixtures are synthetic (`fixture-owner/fixture-workspace`).
  Packages, scripts, CI, and validation depend on nothing consumer-specific.
- **No telemetry; offline by default.** Validation and scaffolding run offline.
  Only explicit commands touch the network: `skills sync` through a pinned
  `skills` CLI, `registry clone` and `registry pull` through `gh` and `git`.
- macOS and Linux only. Reject Windows-shaped absolute paths as untrusted
  input.
- Before touching a check or anything in `parity/`, read
  [the parity rules](parity/README.md).
  Gate new behavior behind config and leave it off by default.

## Verify

[Setup and checks](CONTRIBUTING.md#setup). Docs-only changes need no runtime proof.
`pnpm exec vp test run --since-last-run` misses filesystem and Git fixture edits.
