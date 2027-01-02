![workspace-kit — validates and scaffolds agent workspaces.](https://uinaf.dev/og/banner/workspace-kit.png)

# uinaf/workspace-kit

Create and check an agent workspace: a Git repository with instructions,
project references and optional skills for coding agents. Package-manager
workspaces are a separate concept.

## Install

On macOS or Linux, use pnpm, [a supported Node release](https://github.com/uinaf/workspace-kit/blob/main/package.json)
(`engines.node`) and Git on `PATH`.

**New workspace:** in an empty directory, run:

```sh
pnpm dlx @uinaf/workspace-kit@latest init --profile personal
pnpm install
pnpm verify
```

Fill in the `AGENTS.md` TODOs before use. See [profiles](docs/convention.md#profiles-init)
for `work`, `runtime` and `--wiki`.

**Already have a `package.json`?** [Adopt the existing workspace](docs/convention.md#adopting-an-existing-workspace).

## Use

Use the pinned CLI locally and in CI:

```sh
pnpm exec workspace-kit verify    # offline validation gate
pnpm exec workspace-kit --help    # list commands on stderr and exit 2
```

Choose checks in [workspace.json](docs/convention.md#configuration-reference-workspacejson).
Run [secret detection](docs/convention.md#repository-security-composition) in your own CI.

## Contributing

See [CONTRIBUTING.md](https://github.com/uinaf/workspace-kit/blob/main/CONTRIBUTING.md). Vulnerabilities:
[SECURITY.md](https://github.com/uinaf/workspace-kit/security/policy).

## License

[MIT](LICENSE)
