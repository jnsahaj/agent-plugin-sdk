import type { HarnessId, OutputFile, Plugin } from "./types.js";
import { allHarnessIds, getHarness } from "./harnesses/index.js";
import type { InstallScope } from "./harnesses/types.js";
import { validatePlugin } from "./validate.js";
import { writeOutputFile } from "./util/fs.js";
import { join } from "node:path";

export interface InstallOptions {
  targets?: HarnessId[];
  scope?: InstallScope;
  /** When set, plan the install and return it without writing files. */
  dryRun?: boolean;
}

export interface InstalledSkill {
  harness: HarnessId;
  skill: string;
  dir: string;
  files: string[];
}

/**
 * Install a plugin's skills directly into the local harness skill directories
 * (project-scoped by default, or `~`-global with `scope: "global"`).
 *
 * Reuses each harness's `emit` output so installed `SKILL.md` files are byte-for-
 * byte identical to what `build` produces — install just relocates the `skills/`
 * subtree into the harness's real skills dir.
 */
export function installSkills(
  plugin: Plugin,
  options: InstallOptions = {},
): InstalledSkill[] {
  validatePlugin(plugin);
  const targets = options.targets ?? allHarnessIds;
  const scope = options.scope ?? "project";
  const results: InstalledSkill[] = [];

  for (const id of targets) {
    const harness = getHarness(id);
    const emitted = harness.emit(plugin);

    for (const skill of plugin.skills ?? []) {
      const prefix = `skills/${skill.name}/`;
      const dir = harness.skillInstallDir(scope, skill.name);
      const skillFiles = emitted.filter((f) => f.path.startsWith(prefix));
      const written: string[] = [];

      for (const f of skillFiles) {
        const rel = f.path.slice(prefix.length);
        const abs = join(dir, rel);
        if (!options.dryRun) {
          writeOutputFile(abs, relocate(f, rel));
        }
        written.push(abs);
      }

      results.push({ harness: id, skill: skill.name, dir, files: written });
    }
  }

  return results;
}

function relocate(file: OutputFile, path: string): OutputFile {
  return { ...file, path };
}
