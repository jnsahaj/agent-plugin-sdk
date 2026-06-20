import { join, dirname } from "node:path";
import type { HarnessId, OutputFile, Plugin } from "./types.js";
import { allHarnessIds, getHarness } from "./harnesses/index.js";
import type { Harness, InstallScope } from "./harnesses/types.js";
import { validatePlugin } from "./validate.js";
import { writeOutputFile } from "./util/fs.js";

export interface InstallOptions {
  targets?: HarnessId[];
  scope?: InstallScope;
  /** When set, plan the install and return it without writing files. */
  dryRun?: boolean;
}

/** One installed feature (a skill directory or a command file). */
export interface InstalledItem {
  harness: HarnessId;
  kind: "skill" | "command";
  name: string;
  /** Absolute paths written (or that would be written, in dry-run). */
  files: string[];
  /** A note about a harness-specific quirk, e.g. Codex commands forced to global. */
  note?: string;
}

/**
 * Install a plugin's skills and commands directly into the local harness
 * directories (project-scoped by default, or `~`-global with `scope: "global"`).
 *
 * Reuses each harness's `emit` output so installed files are byte-for-byte
 * identical to what `build` produces — install just relocates each feature's
 * subtree into the harness's real directory.
 */
export function installSkills(
  plugin: Plugin,
  options: InstallOptions = {},
): InstalledItem[] {
  validatePlugin(plugin);
  const targets = options.targets ?? allHarnessIds;
  const scope = options.scope ?? "project";
  const results: InstalledItem[] = [];

  for (const id of targets) {
    const harness = getHarness(id);
    const emitted = harness.emit(plugin);

    for (const skill of plugin.skills ?? []) {
      results.push(
        installSkill(harness, emitted, skill.name, scope, options.dryRun),
      );
    }

    for (const command of plugin.commands ?? []) {
      const item = installCommand(
        harness,
        emitted,
        command.name,
        scope,
        options.dryRun,
      );
      if (item) results.push(item);
    }
  }

  return results;
}

function installSkill(
  harness: Harness,
  emitted: OutputFile[],
  name: string,
  scope: InstallScope,
  dryRun: boolean | undefined,
): InstalledItem {
  const prefix = `skills/${name}/`;
  const dir = harness.skillInstallDir(scope, name);
  const files: string[] = [];

  for (const f of emitted.filter((f) => f.path.startsWith(prefix))) {
    const abs = join(dir, f.path.slice(prefix.length));
    if (!dryRun) writeOutputFile(abs, { ...f, path: abs });
    files.push(abs);
  }

  return { harness: harness.id, kind: "skill", name, files };
}

function installCommand(
  harness: Harness,
  emitted: OutputFile[],
  name: string,
  scope: InstallScope,
  dryRun: boolean | undefined,
): InstalledItem | null {
  const target = harness.commandInstallPath(scope, name);
  if (!target) return null;

  // The emitted command file lives at <prefix>/<name>.md; find it by basename
  // so we stay agnostic to whether the harness used commands/ or prompts/.
  const file = emitted.find((f) => f.path.endsWith(`/${name}.md`));
  if (!file) return null;

  if (!dryRun) writeOutputFile(target, { ...file, path: target });

  let note: string | undefined;
  if (harness.commandsGlobalOnly && scope === "project") {
    note = `${harness.displayName} commands are global-only → installed to ${dirname(target)}`;
  }

  return { harness: harness.id, kind: "command", name, files: [target], note };
}
