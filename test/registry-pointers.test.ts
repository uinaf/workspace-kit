import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vite-plus/test";
import { tempDir } from "./temp-dir.ts";

const cli = join(import.meta.dirname, "..", "src", "cli.ts");

const marker =
  "Generated from `projects.json` by `workspace-kit registry pointers`; edit the registry, then rerun it.";

function kit(cwd: string, ...args: Array<string>) {
  return spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });
}

function workspace(
  projects: unknown,
  pointers: unknown = { dir: "docs/projects" },
  allowReferences = false,
): string {
  const dir = tempDir("registry-pointers-");
  execFileSync("git", ["init", "-q"], { cwd: dir });
  writeFileSync(
    join(dir, "workspace.json"),
    JSON.stringify({
      registry: {
        allowReferences,
        file: "projects.json",
        entry: { required: ["name", "repo", "path", "owns", "mode"], optional: ["branch"] },
        project: { pathPrefix: "~/projects/", modes: ["managed", "route-only"] },
        pointers,
      },
    }),
  );
  writeFileSync(join(dir, "projects.json"), JSON.stringify(projects));

  return dir;
}

const projects = {
  tools: [
    {
      name: "kit",
      repo: "fixture-owner/kit",
      path: "~/projects/fixture-owner/kit",
      owns: "the CLI\nand its docs",
      mode: "managed",
      branch: "main",
    },
  ],
  apps: [
    {
      name: "web",
      repo: "fixture-owner/web",
      path: "~/projects/fixture-owner/web",
      owns: "the web app",
      mode: "route-only",
    },
  ],
};

test("registry pointers writes one index and one file per category", () => {
  const dir = workspace(projects);
  const result = kit(dir, "registry", "pointers");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    "wrote docs/projects/tools.md\nwrote docs/projects/apps.md\nwrote docs/projects/README.md\nregistry-pointers ok\n",
  );
  assert.equal(
    readFileSync(join(dir, "docs/projects/README.md"), "utf8"),
    `# Projects\n\n${marker}\n\n- [tools](tools.md): kit\n- [apps](apps.md): web\n`,
  );
  assert.equal(
    readFileSync(join(dir, "docs/projects/tools.md"), "utf8"),
    `# tools\n\n${marker}\n\n- **kit**: the CLI and its docs (\`~/projects/fixture-owner/kit\`, \`fixture-owner/kit\`, managed, branch \`main\`)\n`,
  );
  assert.equal(
    readFileSync(join(dir, "docs/projects/apps.md"), "utf8"),
    `# apps\n\n${marker}\n\n- **web**: the web app (\`~/projects/fixture-owner/web\`, \`fixture-owner/web\`, route-only)\n`,
  );
  assert.equal(kit(dir, "registry", "pointers", "--check").status, 0);
  assert.equal(kit(dir, "verify").status, 0);
});

test("verify fails on pointer drift and a rerun purges only generated files", () => {
  const dir = workspace(projects);
  assert.equal(kit(dir, "registry", "pointers").status, 0);
  writeFileSync(join(dir, "docs/projects/notes.md"), "# Notes\n");
  writeFileSync(join(dir, "projects.json"), JSON.stringify({ tools: projects.tools }));

  const check = kit(dir, "registry", "pointers", "--check");
  assert.equal(check.status, 1);
  assert.equal(
    check.stderr,
    "would write docs/projects/README.md\nwould delete docs/projects/apps.md\n",
  );
  assert.ok(existsSync(join(dir, "docs/projects/apps.md")));

  const verify = kit(dir, "verify", "--json");
  assert.equal(verify.status, 1);
  const report = JSON.parse(verify.stdout) as { checks: Record<string, string> };
  assert.equal(report.checks.registryPointers, "fail");

  assert.equal(kit(dir, "registry", "pointers").status, 0);
  assert.equal(existsSync(join(dir, "docs/projects/apps.md")), false);
  assert.equal(readFileSync(join(dir, "docs/projects/notes.md"), "utf8"), "# Notes\n");
  assert.equal(kit(dir, "verify").status, 0);
});

test("renaming a category's case leaves exactly the new pointer file", () => {
  const dir = workspace({ Tools: projects.tools });
  assert.equal(kit(dir, "registry", "pointers").status, 0);
  writeFileSync(join(dir, "projects.json"), JSON.stringify({ tools: projects.tools }));
  assert.equal(kit(dir, "registry", "pointers").status, 0);
  assert.deepEqual(readdirSync(join(dir, "docs/projects")).sort(), ["README.md", "tools.md"]);
  assert.match(readFileSync(join(dir, "docs/projects/tools.md"), "utf8"), /^# tools\n/);
  assert.equal(kit(dir, "verify").status, 0);
});

test("registry pointers rejects unsafe categories and misconfiguration", () => {
  const unsafe = workspace({ "../x": [] });
  const result = kit(unsafe, "registry", "pointers");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /category \.\.\/x cannot name a pointer file/);

  const readme = workspace({ README: [] });
  assert.match(kit(readme, "registry", "pointers").stderr, /cannot name a pointer file/);

  const folded = workspace({ tools: [], Tools: [] });
  assert.match(
    kit(folded, "registry", "pointers").stderr,
    /category Tools cannot name a pointer file/,
  );
  assert.equal(existsSync(join(folded, "docs")), false);

  const root = workspace(projects, { dir: "." });
  assert.match(
    kit(root, "registry", "pointers").stderr,
    /registry.pointers.dir must stay inside the workspace/,
  );

  const symlinked = workspace(projects);
  mkdirSync(join(symlinked, "elsewhere"));
  execFileSync("ln", ["-s", "elsewhere", join(symlinked, "docs")]);
  assert.equal(kit(symlinked, "registry", "pointers").status, 1);
  assert.equal(existsSync(join(symlinked, "elsewhere", "projects")), false);

  const dir = tempDir("registry-pointers-config-");
  writeFileSync(
    join(dir, "workspace.json"),
    JSON.stringify({
      registry: {
        file: "projects.json",
        entry: { required: [], optional: [] },
        pointers: { dir: "docs/projects" },
      },
    }),
  );
  assert.match(
    kit(dir, "config", "validate").stderr,
    /registry.pointers requires registry.project/,
  );
});

function referencedWorkspace() {
  return workspace(
    {
      extends: [{ workspace: "shared", categories: ["tools"] }],
      tools: [{ ...projects.tools[0], mode: "route-only" }],
    },
    undefined,
    true,
  );
}

test("references require opt-in and relative paths", () => {
  const data = { extends: [{ workspace: "https://example.org/repo" }] };
  assert.match(kit(workspace(data), "registry", "validate").stderr, /category extends/);
  assert.match(
    kit(workspace(data, undefined, true), "registry", "validate").stderr,
    /relative workspace/,
  );
});

test("registry references select categories and keep the nearest definition", () => {
  const root = referencedWorkspace();
  const shared = join(root, "shared");
  mkdirSync(shared);
  writeFileSync(
    join(shared, "projects.json"),
    JSON.stringify({
      ...projects,
      tools: [...projects.tools, { ...projects.apps[0], mode: "route-only" }],
    }),
  );
  const result = kit(root, "registry", "pointers");
  assert.equal(result.status, 0, result.stderr);
  const tools = readFileSync(join(root, "docs/projects/tools.md"), "utf8");
  assert.match(tools, /kit.*route-only/);
  assert.match(tools, /web.*route-only.*shared\/projects.json/);
  assert.equal(existsSync(join(root, "docs/projects/apps.md")), false);
  const path = kit(root, "registry", "path", "tools/web", "--mode", "route-only");
  assert.equal(path.status, 0, path.stderr);
  assert.match(path.stdout, /fixture-owner\/web/);
  assert.equal(kit(root, "registry", "pointers", "--check").status, 0);
});

test("registry references fail with the unreadable path and reject cycles", () => {
  const root = referencedWorkspace();
  assert.match(kit(root, "registry", "validate").stderr, /shared\/projects.json/);
  mkdirSync(join(root, "shared"));
  writeFileSync(
    join(root, "shared/projects.json"),
    JSON.stringify({ extends: [{ workspace: ".." }] }),
  );
  assert.match(kit(root, "registry", "validate").stderr, /cycle/);
});

test("inherited entries must satisfy local policy before any checkout operation", () => {
  const root = referencedWorkspace();
  mkdirSync(join(root, "shared"));
  writeFileSync(
    join(root, "shared/projects.json"),
    JSON.stringify({ tools: [{ ...projects.apps[0], mode: "unsupported" }] }),
  );

  for (const command of ["validate", "status", "pull", "clone", "pointers"]) {
    const result = kit(root, "registry", command);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /unsupported/);
  }

  assert.equal(existsSync(join(root, "docs")), false);
});
