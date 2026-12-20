import uinaf, { env, ignorePatterns } from "@uinaf/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";
import { kitVersion } from "./src/version.ts";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    setupFiles: ["test/setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
    },
  },
  pack: {
    entry: ["src/cli.ts"],
    dts: false,
    define: {
      __WORKSPACE_KIT_VERSION__: JSON.stringify(kitVersion()),
    },
  },
  staged: {
    "*.{js,mjs,cjs,ts,mts,cts}": "vp check --fix",
  },
  fmt: {
    ignorePatterns: ["parity/legacy/**", "parity/fixtures/**"],
  },
  lint: {
    extends: [uinaf],
    env,
    ignorePatterns: [...ignorePatterns, "parity/legacy/**", "parity/fixtures/**"],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    rules: {
      "anti-slop/no-runtime-typeof": "off",
      "anti-slop/no-unknown-parameters": "off",
      "anti-slop/require-safety-comment-for-type-assertion": "off",
      curly: "off",
      "quality/no-known-value-widening": "off",
      "quality/no-unknown-returns": "off",
      "quality/no-unsafe-dictionary-type": "off",
      "typescript/no-unsafe-argument": "off",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-type-assertion": "off",
    },
    overrides: [
      {
        files: ["parity/scenarios.ts"],
        rules: {
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-call": "off",
          "typescript/no-unsafe-member-access": "off",
        },
      },
      {
        files: [
          "test/cli-commands.test.ts",
          "test/parity-oracle.test.ts",
          "test/security-boundaries.test.ts",
        ],
        rules: { "typescript/no-unsafe-call": "off" },
      },
      {
        files: ["src/cli.ts", "scripts/**", "parity/capture.ts"],
        rules: { "no-console": "off" },
      },
    ],
  },
});
