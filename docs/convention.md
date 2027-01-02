# The agent workspace convention

You supply the workspace content and policy. Enable checks by adding sections
to `workspace.json`. Omit a section to disable its checks. Extra files need
no declaration, but checks such as the wiki index can still cover them.

## 1. Instructions

Keep instructions in the root `AGENTS.md`. Leave out harness and runtime
mechanics. Make `CLAUDE.md` a regular file containing `@AGENTS.md`.
In `doctor` and `verify`, `links` requires a symlink to the configured target
if the path exists. `links check` also fails when it is missing.
List a link in `required` too if it must exist for `doctor` and `verify`.
Review the prose yourself.

## 2. Wiki (optional)

`"wiki": {}` adopts a Markdown wiki that agents maintain: one page per topic,
an index, and an optional log. `root` sets its directory (default `docs`).

- Every `.md` page under the root has an inline link or wikilink in
  `<root>/index.md`, except `index.md` and `log.md`. Reference definitions do
  not count as entries.
- Relative links and `[[wikilinks]]` in every page resolve. A wikilink
  resolves page-relative, then root-relative, with `.md` appended when it has
  no extension. Code spans and fenced blocks are ignored.
- When `<root>/log.md` exists, each `## ` heading reads
  `## [YYYY-MM-DD] summary` and dates never go backwards.
- The `registry.pointers.dir` tree is skipped; it carries its own index.

Omit `wiki` for runtime-managed memory such as `memory/YYYY-MM-DD.md` and
`MEMORY.md`. Other checks, including configured line limits, still apply.

## 3. Skills (optional)

Locally authored skills live in `skills/<name>/SKILL.md`. Remote GitHub skills
are declared in `skills/skills.json` with an explicit name and `owner/repo`
source:

```json
{
  "skills": [{ "name": "workspace-helper", "source": "example/skill-library" }]
}
```

Enable `"skills": {}` in `workspace.json`, then run
`pnpm exec workspace-kit skills sync`. The resulting layout:

```text
skills/local-skill/                   authored source
skills/skills.json                    remote manifest
skills/workspace-kit-lock.json        generated workspace-kit ownership
.agents/skills/local-skill            link to ../../skills/local-skill
.agents/skills/workspace-helper/      copied remote skill
.claude/skills                        link to ../.agents/skills
```

- Sync validates every destination first and stops at the first conflict.
  Unmanaged directories, symlinks, and mismatched provenance need the owner
  to resolve them.
- Remote entries install through a pinned `skills` CLI (project scope, copy
  mode, telemetry off), which owns retrieval, security assessment, and
  hashes.
- Sync removes a copy that left the manifest only when
  `skills/workspace-kit-lock.json` and `skills-lock.json` still record the
  same source.
- After an interrupted removal, rerun `skills sync`. If both the copy and
  its dependency entry are gone, sync clears the stale ownership record.
  If an install stops before ownership is recorded, move the unverified
  copy outside `.agents/skills/` before retrying. Compare it with the new
  copy before discarding anything.

Commit both lock files with the copied remote skills. `skills check` verifies
declarations, links, copies, and provenance offline; `doctor` runs it when
`skills` exists. Machine-global skills stay consumer-owned.

## Adopting an existing workspace

1. `pnpm add --save-dev --save-exact @uinaf/workspace-kit`
2. Pin `packageManager` in `package.json` to an exact `pnpm@` version and add
   a `verify` script that runs `workspace-kit verify`.
3. Declare the workspace's sections in `workspace.json`.
4. If you use [skills](#3-skills-optional), declare them and sync them.
5. Run `pnpm verify` and the repository's CI before deploying the checkout
   to a runtime.

An npm workspace moves its scripts and docs to `pnpm`, runs `pnpm import` or
`pnpm install`, and deletes `package-lock.json`. Set `packageManager.enforce`
to true only after the pin and lockfile match.

## 4. Operations (optional)

- **Registry**: a JSON file that maps project categories to entries
  (`{name, repo, path, owns, mode, …}`); config declares the entry shape.
  - `registry.project` enables `registry validate`: allowed modes, checkout
    prefix, origin hosts (default `["github.com"]`), repository owners,
    required entries, and an entry limit.
  - Set `registry.allowReferences` to `true` only for trusted workspaces.
    Add `"extends": [{"workspace": "../shared", "categories": ["tools"]}]`
    to the registry. Each path is relative to the workspace declaring it.
    References use the same registry filename and can extend other local
    workspaces. Omit `categories` to include all. Missing files and cycles fail.
    A local entry replaces the entire matching `category/name` entry.
    Otherwise the first reference wins, including its mode. The local
    policy checks the combined registry. Pointers identify the source file.
  - A present checkout must match its path and an allowed host over HTTPS,
    SCP-style SSH, or `ssh://`. Credentials in URLs, unsafe paths, portable
    path aliases, duplicate roots, and unsafe catalogs fail. Missing checkouts
    pass.
  - `registry clone`, `status`, and `pull` validate first. Clone and pull act
    only on `managed` entries; pull is `--ff-only` and enforces a configured
    branch.
  - `registry path <category/name> [--mode <mode>]` prints one validated
    absolute checkout path for consumer scripts.
  - `registry.pointers.dir` enables `registry pointers`: it writes a
    `README.md` index and one `<category>.md` per registry category, one line
    per entry. Link the index from `AGENTS.md` so agents load only the
    category they need. Category names must be safe file names. A rerun
    deletes stale category files that carry the generated marker and keeps
    every other file.
- **Ownership contract**: for peered workspaces split from one ancestor,
  `workspace.contract.json` names the repository, its peer, the shared
  ancestor commit, and required and forbidden owner paths. `contract check`
  validates the local side. `contract peer` also proves reciprocity and that
  no post-split commit id appears in both histories; cherry-picks get new ids
  and pass, so cross-workspace moves stay human-reviewed patches.
- **Handoff gate**: `contract handoff <paths…>` screens proposed
  cross-workspace paths against the configured denylist. Absolute paths,
  `..` traversal, Windows drive and UNC paths, and `.env*` basenames are
  always blocked. Passing means "eligible for human review", never approval.
- **Documentation links**: `docs links` checks relative destinations in
  tracked Markdown links, images, and reference definitions; code, external,
  and fragment-only links are skipped. Targets must be tracked: an ignored
  file fails, and an untracked one is reported as untracked. Backslashes in
  checked paths are reported as non-portable.
- **Package manager (opt-in)**: with `packageManager.enforce`, `doctor` and
  `verify` require a `pnpm@` pin in `package.json#packageManager` and reject
  `package-lock.json` and `yarn.lock`. `init` turns it on. Use
  `allowForeignLockfiles` only while replacing a lockfile.

## Configuration reference (`workspace.json`)

```jsonc
{
  "minVersion": "0.1.0", // kit refuses to run if older
  "required": ["AGENTS.md", "CLAUDE.md"], // files that must exist; CLAUDE.md contains @AGENTS.md
  "forbidden": [".env"], // files that must not exist
  "links": [], // optional relative symlinks, e.g. { "path": "ALIAS.md", "target": "AGENTS.md" }
  "registry": {
    "file": "projects.json",
    "entry": {
      "required": ["name", "repo", "path", "owns", "mode"],
      "optional": ["branch", "catalog"],
    },
    "project": {
      "pathPrefix": "~/projects/",
      "modes": ["managed", "route-only"],
      "originHosts": ["github.com"],
      "allowedOwners": ["fixture-owner"],
      "mustContain": [{ "repo": "fixture-owner/workspace", "mode": "managed" }],
      "maxEntries": 25,
      "catalog": { "field": "catalog", "modes": ["managed"] },
    },
    "pointers": { "dir": "docs/projects" }, // needs registry.project
  },
  "wiki": { "root": "docs" },
  "limits": [
    // soft limits: warnings, never failures
    { "pattern": "MEMORY.md", "maxLines": 200 },
    { "pattern": "memory/????-??-??.md", "maxLines": 80 },
  ],
  "contract": { "file": "workspace.contract.json" },
  "handoff": { "paths": ["AGENTS.md"], "prefixes": ["memory/"] },
  "docsLinks": { "enabled": false, "exclude": [] },
  "skills": {},
  "packageManager": { "enforce": false, "allowForeignLockfiles": false },
}
```

- The real file is strict JSON without comments; every section is optional.
- Runtime ignores unknown keys; `config validate` warns with their full paths.
- Workspace file paths are repository-relative and stay inside the workspace.
  Components ending in a space or period are rejected; symlinked scan and
  output directories are rejected. Link targets may use `..` only when they
  resolve inside the workspace, and link paths must be unique ignoring case.
- Every list is workspace policy; the kit ships no consumer defaults.
- `allowedOwners` matches the first segment of each repository path. Each
  `mustContain` pair requires exactly one entry with that repository and
  mode. `maxEntries` counts entries across all categories; zero means an
  intentionally empty registry.

## Output contract

- Text checks report errors on stderr, one per line. Exit 0 means success,
  1 a failed check or any other error, such as an invalid config, and 2 a
  usage error. Most checks print `<check> ok` on success. A passing handoff
  lists the eligible paths (parity-locked).
- `doctor --json` and `verify --json` each emit exactly one newline-terminated
  `{"status","failed","warnings","checks","errors"}` object on stdout and keep
  stderr empty, including configuration and operational failures. The object
  never includes file-content excerpts.
- Checks are deterministic, offline, and credential-free.
- `contract peer` reads history and needs a full clone (`fetch-depth: 0` in
  CI).
- `verify` validates `workspace.json`, runs the configured `doctor` checks,
  `registry validate` when `registry.project` exists,
  `registry pointers --check` when `registry.pointers` exists and the
  registry is valid.
- `registry pointers --check` prints each pending `would write` or
  `would delete` to stderr and exits 1 when any exist.
- `registry validate` checks the registry and local checkouts offline.
  `registry status` also runs `git status -sb` in present checkouts.
  Neither fetches, pulls or edits files in a checkout.
  `registry clone` runs `gh repo clone`; `registry pull` runs
  `git pull --ff-only`.
- `hooks install` sets `core.hooksPath` to `.githooks`.

## Repository security composition

Secret detection runs in the workspace's own CI. Add that workflow's path to
`required` so `doctor` keeps it present.

## Profiles (`init`)

- [Install](../README.md#install) in an empty directory. `init` adds scripts
  and pins `@uinaf/workspace-kit` as a dev dependency.
- `init` skips existing files except for a migration: it replaces a `CLAUDE.md`
  symlink to `AGENTS.md` or `./AGENTS.md` with the [regular file](#1-instructions).
  When that file contains exactly `@AGENTS.md` and a newline, `init` removes
  the matching symlink rule from `workspace.json`, even on a rerun.
- Reruns require the profile scripts, the exact kit dev dependency and a
  pnpm pin in any existing `package.json`. Otherwise `init` stops before
  writing. [Adopt manually](#adopting-an-existing-workspace).
- Reruns keep the wiki choice. `--wiki` against a config without
  `wiki`, or an unreadable config, fails before scaffolding.

Profiles:

- `work`: a home repo for launching agents, with no personal files: `AGENTS.md`,
  `CLAUDE.md` (`@AGENTS.md`), `package.json`, `docs/README.md`, `workspace.json`,
  an empty `projects.json` with no owner allowlist, its lifecycle scripts, and
  generated pointers in `docs/projects/`.
- `personal` (default): everything in `work`, plus `README.md`, a handoff policy, a hook
  installer, and a `verify` pre-commit hook.
- `runtime`: everything in `personal`, plus `HEARTBEAT.md` and `IDENTITY.md`
  placeholders for always-on runtime identities. Declare and sync [skills](#3-skills-optional)
  using the empty `skills/skills.json`, `.agents/skills/` and `.claude/skills` link.

No profile declares a wiki by default. `--wiki` replaces `docs/README.md`
with `docs/index.md` and `docs/log.md`, sets `"wiki": { "root": "docs" }`, and
adds a Knowledge section to `AGENTS.md` on how agents maintain the wiki.

Replace the `AGENTS.md` TODOs before using the workspace. A fresh scaffold
passes `verify` even while they remain. Configure the ownership contract
once an origin remote and a peer exist.

## Exact check semantics

See the [parity rules](https://github.com/uinaf/workspace-kit/tree/main/parity)
for contract and handoff output and `test/unit.test.ts` for deliberate quirks.
