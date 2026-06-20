import { homedir } from "node:os";
import { join } from "node:path";
import type { OutputFile, Plugin } from "../types.js";
import { compact } from "../util/frontmatter.js";
import type { Harness, InstallScope } from "./types.js";
import { emitCommandFile, emitSkillDir, json } from "./shared.js";

/**
 * OpenCode (sst/opencode) emitter.
 *
 * OpenCode reads skills natively from `.opencode/skills/<name>/SKILL.md`. There
 * is no manifest required for a skills-only bundle, so we emit the skill dirs
 * under `skills/` plus a small `aps.json` describing the bundle (purely
 * informational — OpenCode ignores it) so the output root is self-describing.
 *
 * Recognized frontmatter fields: `name` (must equal the dir name), `description`
 * (1-1024 chars), `license`, `compatibility`, `metadata`. `allowed-tools` is
 * best-effort and not part of the documented recognized set, so it is dropped.
 */
export const opencode: Harness = {
  id: "opencode",
  displayName: "OpenCode",

  emit(plugin: Plugin): OutputFile[] {
    const files: OutputFile[] = [];

    files.push({
      path: "aps.json",
      content: json(
        compact({
          name: plugin.id,
          version: plugin.version ?? "0.0.0",
          description: plugin.description,
          skills: (plugin.skills ?? []).map((s) => s.name),
        }),
      ),
    });

    for (const skill of plugin.skills ?? []) {
      const frontmatter = compact({
        name: skill.name,
        description: skill.description,
        license: skill.license,
        compatibility: "opencode",
        metadata: skill.metadata,
      });
      files.push(...emitSkillDir(skill, frontmatter, "skills"));
    }

    // OpenCode commands live in commands/ (plural). Body is native 1-based and
    // supports !`shell`/@file injection, all passed through. allowed-tools is not
    // an OpenCode command field, so it is dropped here.
    for (const command of plugin.commands ?? []) {
      const frontmatter = compact({
        description: command.description,
        model: command.model,
      });
      files.push(
        emitCommandFile(command.name, frontmatter, command.body, "commands"),
      );
    }

    return files;
  },

  skillInstallDir(scope: InstallScope, name: string): string {
    const root =
      scope === "global"
        ? join(homedir(), ".config", "opencode", "skills")
        : join(".opencode", "skills");
    return join(root, name);
  },

  commandInstallPath(scope: InstallScope, name: string): string {
    const root =
      scope === "global"
        ? join(homedir(), ".config", "opencode", "commands")
        : join(".opencode", "commands");
    return join(root, `${name}.md`);
  },
};
