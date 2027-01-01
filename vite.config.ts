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
    rules: {
      curly: "off",
    },
    overrides: [
      {
        files: ["test/**/*.test.ts"],
        rules: {
          "typescript/no-unsafe-argument": "off",
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-call": "off",
          "typescript/no-unsafe-member-access": "off",
          "typescript/no-unsafe-type-assertion": "off",
        },
      },
      {
        files: ["src/cli.ts", "scripts/**", "parity/capture.ts"],
        rules: { "no-console": "off" },
      },
    ],
  },
});
