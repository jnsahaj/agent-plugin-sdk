import { homedir } from "node:os";
import { join } from "node:path";
import type { OutputFile, Plugin } from "../types.js";
import { compact } from "../util/frontmatter.js";
import type { Harness, InstallScope } from "./types.js";
import { emitSkillDir, json } from "./shared.js";

/**
 * Claude Code emitter.
 *
 * Plugin layout (docs: code.claude.com/docs/en/plugins-reference):
 *   <root>/.claude-plugin/plugin.json
 *   <root>/skills/<name>/SKILL.md
 *
 * Skill frontmatter recognizes `name`, `description`, `allowed-tools` (among
 * others). `allowed-tools` is the documented space/comma list form.
 */
export const claude: Harness = {
  id: "claude",
  displayName: "Claude Code",

  emit(plugin: Plugin): OutputFile[] {
    const files: OutputFile[] = [];

    files.push({
      path: ".claude-plugin/plugin.json",
      content: json(
        compact({
          name: plugin.id,
          version: plugin.version ?? "0.0.0",
          description: plugin.description,
          author: plugin.author,
          homepage: plugin.homepage,
          license: plugin.license,
        }),
      ),
    });

    for (const skill of plugin.skills ?? []) {
      const frontmatter = compact({
        name: skill.name,
        description: skill.description,
        "allowed-tools": skill.allowedTools?.join(" "),
      });
      files.push(...emitSkillDir(skill, frontmatter, "skills"));
    }

    return files;
  },

  skillInstallDir(scope: InstallScope, name: string): string {
    const root =
      scope === "global"
        ? join(homedir(), ".claude", "skills")
        : join(".claude", "skills");
    return join(root, name);
  },
};
