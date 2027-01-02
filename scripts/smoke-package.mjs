import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, posix, relative, resolve, sep } from "node:path";
import { gitEnvironmentForRepository } from "../src/lib/gitProcess.ts";

const repoRoot = resolve(import.meta.dirname, "..");
const npm = "npm";
const scratch = mkdtempSync(join(tmpdir(), "workspace-kit-package-smoke-"));

function run(command, args, cwd, env = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: {
      ...gitEnvironmentForRepository(),
      npm_config_cache: join(scratch, "npm-cache"),
      npm_config_update_notifier: "false",
      ...env,
    },
  });

  assert.equal(
    result.status,
    0,
    `${command} ${args.join(" ")} failed\n${result.stdout ?? ""}${result.stderr ?? ""}`,
  );

  return result.stdout ?? "";
}

try {
  const archiveDir = join(scratch, "archive");
  const consumerDir = join(scratch, "consumer");
  const fixtureDir = join(scratch, "fixture-workspace");
  const stagedPackageDir = join(scratch, "package");
  mkdirSync(archiveDir);
  mkdirSync(consumerDir);

  const sourceVersion = run(
    process.execPath,
    [join(repoRoot, "src", "cli.ts"), "--version"],
    repoRoot,
  ).trim();

  cpSync(repoRoot, stagedPackageDir, {
    recursive: true,
    filter(source) {
      const topLevel = relative(repoRoot, source).split(sep)[0];

      return topLevel !== ".git" && topLevel !== "node_modules";
    },
  });
  const stagedManifest = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  stagedManifest.version = sourceVersion;
  writeFileSync(
    join(stagedPackageDir, "package.json"),
    `${JSON.stringify(stagedManifest, null, 2)}\n`,
  );

  const packResult = JSON.parse(
    run(
      npm,
      ["pack", "--json", "--ignore-scripts", "--pack-destination", archiveDir],
      stagedPackageDir,
    ),
  );

  const packed = Array.isArray(packResult) ? packResult[0] : Object.values(packResult)[0];
  assert.ok(packed);
  assert.equal(packed.version, sourceVersion);
  assert.deepEqual(
    packed.files.map((file) => file.path).sort(),
    [
      "LICENSE",
      "README.md",
      "assets/banner.webp",
      "dist/cli.mjs",
      "docs/convention.md",
      "package.json",
    ].sort(),
  );
  const archive = join(archiveDir, packed.filename);

  const readme = run("tar", ["-xOzf", archive, "package/README.md"], repoRoot);

  const images = [...readme.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].flatMap(
    ([, ref]) => {
      const target = ref.replace(/[?#].*$/, "");

      return /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("/") || target.startsWith("#")
        ? []
        : [target];
    },
  );

  assert.ok(images.length > 0, "README.md has no local images to check");

  for (const image of images) {
    const target = posix.normalize(decodeURI(image));

    assert.ok(
      !target.startsWith("../") && packed.files.some((file) => file.path === target),
      `README.md image is missing from the archive: ${image}`,
    );
  }

  run(
    npm,
    ["install", "--offline", "--no-audit", "--no-fund", "--package-lock=false", archive],
    consumerDir,
  );

  const installedCli = join(
    consumerDir,
    "node_modules",
    "@uinaf",
    "workspace-kit",
    "dist",
    "cli.mjs",
  );

  const installedManifest = JSON.parse(
    readFileSync(
      join(consumerDir, "node_modules", "@uinaf", "workspace-kit", "package.json"),
      "utf8",
    ),
  );

  assert.equal(installedManifest.version, sourceVersion);
  assert.equal(installedManifest.dependencies, undefined);

  for (const lifecycle of ["preinstall", "install", "postinstall", "prepare"]) {
    assert.equal(installedManifest.scripts?.[lifecycle], undefined);
  }

  const installedVersion = run(
    npm,
    ["exec", "--offline", "--", "workspace-kit", "--version"],
    consumerDir,
  ).trim();

  assert.equal(installedVersion, sourceVersion);

  run(
    npm,
    [
      "exec",
      "--offline",
      "--",
      "workspace-kit",
      "init",
      "--profile",
      "personal",
      "--wiki",
      "--dir",
      fixtureDir,
    ],
    consumerDir,
  );
  const config = JSON.parse(readFileSync(join(fixtureDir, "workspace.json"), "utf8"));
  assert.equal(config.minVersion, sourceVersion);
  assert.ok(config.registry.entry.required.includes("mode"));
  const fixturePackage = JSON.parse(readFileSync(join(fixtureDir, "package.json"), "utf8"));
  assert.equal(fixturePackage.devDependencies["@uinaf/workspace-kit"], sourceVersion);
  assert.equal(fixturePackage.scripts.verify, "workspace-kit verify");
  assert.deepEqual(fixturePackage.engines, { node: stagedManifest.engines.node });
  assert.equal(fixturePackage.packageManager, stagedManifest.packageManager);
  assert.equal(config.packageManager.enforce, true);
  const hook = readFileSync(join(fixtureDir, ".githooks", "pre-commit"), "utf8");
  assert.match(hook, /pnpm verify/);
  assert.doesNotMatch(hook, /npx/);
  assert.doesNotMatch(hook, /npm run/);
  run(process.execPath, [installedCli, "verify"], fixtureDir);
  run(process.execPath, [installedCli, "registry", "status"], fixtureDir);
  run(process.execPath, [installedCli, "registry", "pointers", "--check"], fixtureDir);
  run("git", ["init", "-q"], fixtureDir);
  run(process.execPath, [installedCli, "hooks", "install"], fixtureDir);
  assert.equal(run("git", ["config", "--get", "core.hooksPath"], fixtureDir).trim(), ".githooks");
  config.skills = {};
  writeFileSync(join(fixtureDir, "workspace.json"), `${JSON.stringify(config, null, 2)}\n`);
  mkdirSync(join(fixtureDir, ".agents", "skills", "fixture-skill"), { recursive: true });
  mkdirSync(join(fixtureDir, ".claude"), { recursive: true });
  symlinkSync("../.agents/skills", join(fixtureDir, ".claude", "skills"));
  const fixtureManifest = "---\nname: fixture-skill\ndescription: Packaged smoke fixture.\n---\n";
  writeFileSync(
    join(fixtureDir, ".agents", "skills", "fixture-skill", "SKILL.md"),
    fixtureManifest,
  );
  mkdirSync(join(fixtureDir, "skills"), { recursive: true });
  writeFileSync(
    join(fixtureDir, "skills", "skills.json"),
    '{\n  "skills": [\n    {\n      "name": "fixture-skill",\n      "source": "fixture/skills"\n    }\n  ]\n}\n',
  );
  writeFileSync(
    join(fixtureDir, "skills-lock.json"),
    `${JSON.stringify(
      {
        version: 1,
        skills: {
          "fixture-skill": {
            source: "fixture/skills",
            computedHash: "dependency-owned",
          },
        },
      },
      null,
      2,
    )}\n`,
  );
  run(process.execPath, [installedCli, "skills", "check"], fixtureDir);
  rmSync(join(fixtureDir, ".agents", "skills", "fixture-skill"), { recursive: true });
  const fakeBin = join(scratch, "bin");
  const skillsArgs = join(scratch, "skills-args.txt");
  mkdirSync(fakeBin);
  const fakeNpx = join(fakeBin, "npx");
  writeFileSync(
    fakeNpx,
    `#!/bin/sh
set -eu
printf '%s\\n' "$*" > "$SKILLS_ARGS_FILE"
mkdir -p .agents/skills/fixture-skill
cat > .agents/skills/fixture-skill/SKILL.md <<'EOF'
---
name: fixture-skill
description: Packaged smoke fixture.
---
EOF
cat > skills-lock.json <<'EOF'
{
  "version": 1,
  "skills": {
    "fixture-skill": {
      "source": "fixture/skills",
      "computedHash": "dependency-owned"
    }
  }
}
EOF
`,
    { mode: 0o755 },
  );
  run(process.execPath, [installedCli, "skills", "sync"], fixtureDir, {
    PATH: `${fakeBin}:${process.env.PATH ?? ""}`,
    SKILLS_ARGS_FILE: skillsArgs,
  });
  assert.equal(
    readFileSync(skillsArgs, "utf8").trim(),
    `--yes skills@${stagedManifest.devDependencies.skills} add fixture/skills --skill fixture-skill --agent universal --copy --yes`,
  );
  run(process.execPath, [installedCli, "skills", "check"], fixtureDir);
  run(process.execPath, [installedCli, "wiki", "check"], fixtureDir);

  console.log(`packed smoke ok (${sourceVersion})`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
