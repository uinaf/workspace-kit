import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { execSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { initWorkspace } from "../src/init.ts";
import { kitVersion } from "../src/version.ts";
import { tempDir } from "./temp-dir.ts";

const root = join(import.meta.dirname, "..");
const cli = join(root, "src", "cli.ts");

for (const profile of ["personal", "runtime", "work"] as const) {
  for (const wiki of [false, true]) {
    test(`init --profile ${profile} ${wiki ? "--wiki " : ""}scaffolds a verify-green workspace`, () => {
      const dir = tempDir(`init-${profile}-`);
      const result = initWorkspace(dir, profile, { wiki });
      assert.equal(existsSync(join(dir, "docs", "index.md")), wiki);
      assert.equal(existsSync(join(dir, "docs", "README.md")), !wiki);
      assert.equal(existsSync(join(dir, "memory")), false);
      assert.equal(existsSync(join(dir, ".env.example")), false);
      assert.match(
        readFileSync(join(dir, "docs", "projects", "README.md"), "utf8"),
        /No registered projects/,
      );
      assert.ok(result.created.includes("docs/projects/README.md"));
      assert.ok(result.created.includes("AGENTS.md"));
      assert.ok(lstatSync(join(dir, "CLAUDE.md")).isFile());
      assert.equal(readFileSync(join(dir, "CLAUDE.md"), "utf8"), "@AGENTS.md\n");

      const agents = readFileSync(join(dir, "AGENTS.md"), "utf8");
      assert.match(agents, /TODO/);
      assert.match(agents, /## Skill Ownership/);
      assert.match(agents, /pnpm verify/);

      const packageJson = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as {
        scripts: Record<string, string>;
        devDependencies: Record<string, string>;
        engines: { node: string };
        packageManager: string;
      };

      const rootPackageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
        engines: { node: string };
        packageManager: string;
      };

      assert.equal(packageJson.devDependencies["@uinaf/workspace-kit"], kitVersion());
      assert.deepEqual(packageJson.engines, rootPackageJson.engines);
      assert.equal(packageJson.packageManager, rootPackageJson.packageManager);
      assert.equal(packageJson.scripts.doctor, "workspace-kit doctor");
      assert.equal(packageJson.scripts.test, "pnpm verify");
      assert.equal(packageJson.scripts.verify, "workspace-kit verify");
      assert.equal(packageJson.scripts["registry:check"], "workspace-kit registry validate");
      assert.equal(packageJson.scripts["registry:clone"], "workspace-kit registry clone");
      assert.equal(packageJson.scripts["registry:status"], "workspace-kit registry status");
      assert.equal(packageJson.scripts["registry:pull"], "workspace-kit registry pull");
      assert.equal(packageJson.scripts["registry:pointers"], "workspace-kit registry pointers");

      if (profile === "personal" || profile === "runtime") {
        const hook = readFileSync(join(dir, ".githooks", "pre-commit"), "utf8");
        assert.match(hook, /pnpm verify/);
        assert.doesNotMatch(hook, /npx/);
        assert.doesNotMatch(hook, /npm run/);
        assert.equal(packageJson.scripts["hooks:install"], "workspace-kit hooks install");

        const config = JSON.parse(readFileSync(join(dir, "workspace.json"), "utf8")) as {
          handoff?: { prefixes?: unknown };
        };

        const prefixes = config.handoff?.prefixes;
        assert.ok(Array.isArray(prefixes));
        assert.ok(prefixes.includes("skills/"));
        assert.ok(prefixes.includes("docs/projects/"));
        assert.equal(prefixes.includes("docs/"), wiki);

        if (profile === "runtime") {
          assert.ok(lstatSync(join(dir, "skills")).isDirectory());
          assert.ok(lstatSync(join(dir, ".agents", "skills")).isDirectory());
          assert.ok(lstatSync(join(dir, ".claude", "skills")).isSymbolicLink());
          assert.equal(readlinkSync(join(dir, ".claude", "skills")), "../.agents/skills");
          assert.deepEqual(JSON.parse(readFileSync(join(dir, "skills", "skills.json"), "utf8")), {
            skills: [],
          });
        }
      }

      execSync("git init -q", { cwd: dir });

      const verify = spawnSync(process.execPath, [cli, "verify"], {
        cwd: dir,
        encoding: "utf8",
      });

      assert.equal(
        verify.status,
        0,
        `verify must pass on a fresh ${profile} scaffold:\n${verify.stderr}`,
      );
      assert.match(verify.stdout, /verify ok/);

      if (profile === "personal" || profile === "runtime") {
        const bin = join(dir, "node_modules", ".bin");
        mkdirSync(bin, { recursive: true });
        const shim = join(bin, "workspace-kit");
        writeFileSync(shim, `#!/bin/sh\nexec "${process.execPath}" "${cli}" "$@"\n`);
        chmodSync(shim, 0o755);

        const hook = spawnSync(join(dir, ".githooks", "pre-commit"), [], {
          cwd: dir,
          encoding: "utf8",
          env: { ...process.env, npm_config_offline: "true" },
        });

        assert.equal(hook.status, 0, `${hook.stdout}${hook.stderr}`);
      }
    });
  }

  test(`init --profile ${profile} never overwrites existing files`, () => {
    const dir = tempDir(`reinit-${profile}-`);
    initWorkspace(dir, profile);
    const before = readFileSync(join(dir, "AGENTS.md"), "utf8");
    const second = initWorkspace(dir, profile);
    assert.equal(second.created.length, 0);
    assert.ok(second.skipped.includes("AGENTS.md"));
    assert.equal(readFileSync(join(dir, "AGENTS.md"), "utf8"), before);
  });
}

test("init replaces a CLAUDE.md symlink with an @AGENTS.md import and drops its link rule", () => {
  const dir = tempDir("init-claude-symlink-");
  initWorkspace(dir, "work");
  rmSync(join(dir, "CLAUDE.md"));
  symlinkSync("AGENTS.md", join(dir, "CLAUDE.md"));
  const configPath = join(dir, "workspace.json");
  const config = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, unknown>;
  config.links = [{ path: "CLAUDE.md", target: "AGENTS.md" }];
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);

  const result = initWorkspace(dir, "work");

  assert.deepEqual(result.created, ["CLAUDE.md"]);
  assert.ok(lstatSync(join(dir, "CLAUDE.md")).isFile());
  assert.equal(readFileSync(join(dir, "CLAUDE.md"), "utf8"), "@AGENTS.md\n");
  assert.deepEqual(JSON.parse(readFileSync(configPath, "utf8")).links, []);

  execSync("git init -q", { cwd: dir });
  const verify = spawnSync(process.execPath, [cli, "verify"], { cwd: dir, encoding: "utf8" });
  assert.equal(verify.status, 0, verify.stderr);
});

const keptLinkRule = { path: "./docs//ALIAS.md", target: "./README.md" };

function workspaceWithClaudeRule(rule: { path: string; target: string }) {
  const dir = tempDir("init-claude-rule-");
  initWorkspace(dir, "work");
  const configPath = join(dir, "workspace.json");
  const config = JSON.parse(readFileSync(configPath, "utf8")) as Record<string, unknown>;
  config.links = [keptLinkRule, rule];
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
  symlinkSync("README.md", join(dir, "docs", "ALIAS.md"));
  execSync("git init -q", { cwd: dir });

  const verify = () => spawnSync(process.execPath, [cli, "verify"], { cwd: dir, encoding: "utf8" });

  return { dir, configPath, verify };
}

for (const rule of [
  { path: "./CLAUDE.md", target: "AGENTS.md" },
  { path: "CLAUDE.md", target: "docs/../AGENTS.md" },
  { path: String.raw`.\CLAUDE.md`, target: String.raw`.\AGENTS.md` },
]) {
  const spelling = `${rule.path} -> ${rule.target}`;

  test(`init converts the symlink and drops the rule spelled ${spelling}`, () => {
    const { dir, configPath, verify } = workspaceWithClaudeRule(rule);
    rmSync(join(dir, "CLAUDE.md"));
    symlinkSync("AGENTS.md", join(dir, "CLAUDE.md"));
    const before = verify();
    assert.equal(before.status, 0, before.stderr);

    initWorkspace(dir, "work");

    assert.equal(readFileSync(join(dir, "CLAUDE.md"), "utf8"), "@AGENTS.md\n");
    assert.deepEqual(JSON.parse(readFileSync(configPath, "utf8")).links, [keptLinkRule]);
    const after = verify();
    assert.equal(after.status, 0, after.stderr);
  });

  test(`init recovers a converted workspace that kept the rule spelled ${spelling}`, () => {
    const { dir, configPath, verify } = workspaceWithClaudeRule(rule);
    const before = verify();
    assert.equal(before.status, 1);
    assert.match(before.stderr, /CLAUDE\.md should be a symlink to AGENTS\.md/);

    initWorkspace(dir, "work");

    assert.equal(readFileSync(join(dir, "CLAUDE.md"), "utf8"), "@AGENTS.md\n");
    assert.deepEqual(JSON.parse(readFileSync(configPath, "utf8")).links, [keptLinkRule]);
    const after = verify();
    assert.equal(after.status, 0, after.stderr);

    const recovered = readFileSync(configPath, "utf8");
    initWorkspace(dir, "work");
    assert.equal(readFileSync(configPath, "utf8"), recovered);
  });
}

test("init drops the link rule when it writes a missing CLAUDE.md", () => {
  const { dir, configPath, verify } = workspaceWithClaudeRule({
    path: "./CLAUDE.md",
    target: "AGENTS.md",
  });

  rmSync(join(dir, "CLAUDE.md"));

  assert.deepEqual(initWorkspace(dir, "work").created, ["CLAUDE.md"]);

  assert.deepEqual(JSON.parse(readFileSync(configPath, "utf8")).links, [keptLinkRule]);
  const after = verify();
  assert.equal(after.status, 0, after.stderr);
});

test("init leaves an authored CLAUDE.md and its link rule alone", () => {
  for (const content of ["@AGENTS.md", "@AGENTS.md\n\nOwner notes.\n", "# Owner notes\n"]) {
    const { dir, configPath } = workspaceWithClaudeRule({
      path: "./CLAUDE.md",
      target: "AGENTS.md",
    });

    writeFileSync(join(dir, "CLAUDE.md"), content);
    const before = readFileSync(configPath, "utf8");

    initWorkspace(dir, "work");

    assert.equal(readFileSync(join(dir, "CLAUDE.md"), "utf8"), content);
    assert.equal(readFileSync(configPath, "utf8"), before);
  }
});

test("init keeps a CLAUDE.md link rule with another target", () => {
  const { dir, configPath } = workspaceWithClaudeRule({
    path: "./CLAUDE.md",
    target: "docs/README.md",
  });

  const before = readFileSync(configPath, "utf8");

  initWorkspace(dir, "work");

  assert.equal(readFileSync(configPath, "utf8"), before);
});

test("init keeps a CLAUDE.md symlink that points elsewhere", () => {
  const dir = tempDir("init-claude-other-");
  writeFileSync(join(dir, "OTHER.md"), "# Other\n");
  symlinkSync("OTHER.md", join(dir, "CLAUDE.md"));

  const result = initWorkspace(dir, "work");

  assert.ok(result.skipped.includes("CLAUDE.md"));
  assert.equal(readlinkSync(join(dir, "CLAUDE.md")), "OTHER.md");
});

test("init reports an unusable destination with filesystem context", () => {
  const root = scratchDirectory("init-blocked-");
  const blocker = join(root, "not-a-directory");
  writeFileSync(blocker, "occupied\n");

  assert.throws(
    () => initWorkspace(join(blocker, "workspace"), "work"),
    /not-a-directory\/workspace is not a usable directory:/,
  );
});

test("init stops before scaffolding around an incompatible existing package", () => {
  const dir = scratchDirectory("init-existing-");
  writeFileSync(join(dir, "package.json"), '{"scripts":{"test":"custom"}}\n');

  assert.throws(
    () => initWorkspace(dir, "personal"),
    /package.json is not compatible.*existing-workspace adoption steps/,
  );
  assert.equal(existsSync(join(dir, "AGENTS.md")), false);
});

test("init accepts an existing workspace with another pnpm pin", () => {
  const dir = scratchDirectory("init-existing-pnpm-");
  initWorkspace(dir, "work");

  const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as {
    packageManager: string;
  };

  manifest.packageManager = "pnpm@1.2.3";
  writeFileSync(join(dir, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);

  assert.equal(initWorkspace(dir, "work").created.length, 0);
  assert.equal(
    (JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { packageManager: string })
      .packageManager,
    manifest.packageManager,
  );
});

test("init refuses a matching package that is missing the pnpm pin", () => {
  const dir = scratchDirectory("init-unpinned-");
  writeFileSync(
    join(dir, "package.json"),
    `${JSON.stringify(
      {
        scripts: {
          doctor: "workspace-kit doctor",
          test: "pnpm verify",
          verify: "workspace-kit verify",
        },
        devDependencies: { "@uinaf/workspace-kit": kitVersion() },
      },
      null,
      2,
    )}\n`,
  );

  assert.throws(
    () => initWorkspace(dir, "work"),
    /package.json is not compatible.*existing-workspace adoption steps/,
  );
  assert.equal(existsSync(join(dir, "AGENTS.md")), false);
});

test("init explains malformed existing package metadata", () => {
  const dir = scratchDirectory("init-malformed-");
  writeFileSync(join(dir, "package.json"), "{");
  assert.throws(() => initWorkspace(dir, "work"), /package.json is not usable by init/);
});

function scratchDirectory(prefix: string): string {
  return tempDir(prefix);
}

test("init keeps the existing wiki choice and refuses malformed existing configuration", () => {
  const withWiki = scratchDirectory("init-existing-wiki-");
  initWorkspace(withWiki, "personal", { wiki: true });
  const config = readFileSync(join(withWiki, "workspace.json"), "utf8");
  assert.equal(initWorkspace(withWiki, "personal").created.length, 0);
  assert.equal(initWorkspace(withWiki, "personal", { wiki: true }).created.length, 0);
  assert.equal(readFileSync(join(withWiki, "workspace.json"), "utf8"), config);

  const without = scratchDirectory("init-existing-no-wiki-");
  writeFileSync(join(without, "workspace.json"), "{}");
  initWorkspace(without, "personal");
  assert.equal(existsSync(join(without, "docs", "index.md")), false);
  assert.throws(() => initWorkspace(without, "personal", { wiki: true }), /conflicts/);

  const invalid = scratchDirectory("init-invalid-config-");
  writeFileSync(join(invalid, "workspace.json"), '{"wiki":{"root":"../out"}}');
  assert.throws(() => initWorkspace(invalid, "personal"), /wiki.root/);
  assert.equal(existsSync(join(invalid, "AGENTS.md")), false);
  writeFileSync(join(invalid, "workspace.json"), "{");
  assert.throws(() => initWorkspace(invalid, "personal"), SyntaxError);
  assert.equal(existsSync(join(invalid, "AGENTS.md")), false);
});
