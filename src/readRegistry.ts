import { realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { RegistryConfig } from "./config.ts";
import { readWorkspaceText } from "./lib/workspaceFs.ts";

type Entry = Record<string, unknown>;

type Categories = Map<string, Array<Entry>>;

export const source = Symbol("registry source");

function record(value: unknown): value is Entry {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function reference(value: unknown) {
  if (
    !record(value) ||
    typeof value.workspace !== "string" ||
    !value.workspace ||
    /[:\\\0\r\n`]/.test(value.workspace) ||
    value.workspace.startsWith("/") ||
    value.workspace.startsWith("~") ||
    Object.keys(value).some((key) => key !== "workspace" && key !== "categories")
  ) {
    throw new Error("extends requires a relative workspace path");
  }

  const categories: unknown = value.categories;

  if (categories === undefined) return { workspace: value.workspace };

  if (
    !Array.isArray(categories) ||
    !categories.length ||
    !categories.every((item) => typeof item === "string" && item.length > 0)
  ) {
    throw new Error("extends categories must be a non-empty list of names");
  }

  return { workspace: value.workspace, categories: new Set<string>(categories) };
}

export function readRegistry(root: string, config: RegistryConfig): unknown {
  if (!config.allowReferences) return JSON.parse(readWorkspaceText(root, config.file));
  const base = realpathSync(root);
  const active = new Set<string>();
  const loaded = new Map<string, Categories>();

  function load(dir: string): Categories {
    const file = join(relative(base, dir), config.file);

    try {
      const canonical = realpathSync(dir);
      const cached = loaded.get(canonical);

      if (cached) return cached;

      if (active.has(canonical)) throw new Error("registry reference cycle");
      active.add(canonical);
      const data: unknown = JSON.parse(readWorkspaceText(canonical, config.file));

      if (!record(data)) throw new Error("expected an object of category arrays");
      const result: Categories = new Map();

      for (const [category, entries] of Object.entries(data)) {
        if (category === "extends") continue;

        if (!Array.isArray(entries) || !entries.every(record))
          throw new Error(`invalid category ${category}`);

        if (canonical !== base)
          for (const entry of entries) Object.defineProperty(entry, source, { value: file });
        result.set(category, entries);
      }

      const refs: unknown = "extends" in data ? data.extends : [];

      if (!Array.isArray(refs)) throw new Error("extends must be an array");

      for (const item of refs) {
        const ref = reference(item);
        const inherited = load(resolve(canonical, ref.workspace));

        for (const [category, entries] of inherited) {
          if (ref.categories && !ref.categories.has(category)) continue;
          const current = result.get(category) ?? [];
          const names = new Set(current.map((entry) => entry.name));
          result.set(category, [...current, ...entries.filter((entry) => !names.has(entry.name))]);
        }
      }

      active.delete(canonical);
      loaded.set(canonical, result);

      return result;
    } catch (error) {
      throw new Error(`${file}: ${error instanceof Error ? error.message : String(error)}`, {
        cause: error,
      });
    }
  }

  return Object.fromEntries(load(base));
}
