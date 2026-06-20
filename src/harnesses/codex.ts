import { homedir } from "node:os";
import { join } from "node:path";
import type { OutputFile, Plugin } from "../types.js";
import { compact } from "../util/frontmatter.js";
import type { Harness, InstallScope } from "./types.js";
import { emitSkillDir, json } from "./shared.js";

/**
 * Codex (OpenAI) emitter.
 *
 * Plugin layout (docs: developers.openai.com/codex/plugins/build):
 *   <root>/.codex-plugin/plugin.json   (manifest points at ./skills/)
 *   <root>/skills/<name>/SKILL.md
 *
 * Codex skill frontmatter is intentionally minimal: only `name` and
 * `description`, both required. Richer metadata would live in agents/openai.yaml
 * (not needed for portable skills). `allowed-tools` is NOT a recognized field
 * here, so it is dropped for this target.
 */
export const codex: Harness = {
  id: "codex",
  displayName: "Codex",

  emit(plugin: Plugin): OutputFile[] {
    const files: OutputFile[] = [];

    files.push({
      path: ".codex-plugin/plugin.json",
      content: json(
        compact({
          name: plugin.id,
          version: plugin.version ?? "0.0.0",
          description: plugin.description,
          skills: "./skills/",
          author: plugin.author,
          homepage: plugin.homepage,
          license: plugin.license,
        }),
      ),
    });

    for (const skill of plugin.skills ?? []) {
      const frontmatter = {
        name: skill.name,
        description: skill.description,
      };
      files.push(...emitSkillDir(skill, frontmatter, "skills"));
    }

    return files;
  },

  skillInstallDir(scope: InstallScope, name: string): string {
    // Codex discovers skills under .agents/skills (project) and ~/.agents/skills (global).
    const root =
      scope === "global"
        ? join(homedir(), ".agents", "skills")
        : join(".agents", "skills");
    return join(root, name);
  },
};
