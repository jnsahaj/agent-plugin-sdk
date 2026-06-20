import { homedir } from "node:os";
import { join } from "node:path";
import type { OutputFile, Plugin } from "../types.js";
import { compact } from "../util/frontmatter.js";
import type { Harness, InstallScope } from "./types.js";
import { emitSkillDir, json } from "./shared.js";

/**
 * Pi (earendil-works/pi) emitter.
 *
 * Pi ships shareable resources as an npm/git "Pi package": a normal package
 * with a `pi` key pointing at conventional dirs, and `keywords: ["pi-package"]`.
 *   <root>/package.json     { pi: { skills: ["./skills"] }, keywords: ["pi-package"] }
 *   <root>/skills/<name>/SKILL.md
 *
 * Pi skill frontmatter recognizes `name`, `description`, `license`,
 * `compatibility`, `metadata`, `allowed-tools`, and `disable-model-invocation`.
 */
export const pi: Harness = {
  id: "pi",
  displayName: "Pi",

  emit(plugin: Plugin): OutputFile[] {
    const files: OutputFile[] = [];

    files.push({
      path: "package.json",
      content: json(
        compact({
          name: plugin.id,
          version: plugin.version ?? "0.0.0",
          description: plugin.description,
          keywords: ["pi-package"],
          author: plugin.author
            ? formatAuthor(plugin.author)
            : undefined,
          homepage: plugin.homepage,
          license: plugin.license,
          pi: { skills: ["./skills"] },
        }),
      ),
    });

    for (const skill of plugin.skills ?? []) {
      const frontmatter = compact({
        name: skill.name,
        description: skill.description,
        license: skill.license,
        metadata: skill.metadata,
        "allowed-tools": skill.allowedTools?.join(" "),
        "disable-model-invocation": skill.disableModelInvocation,
      });
      files.push(...emitSkillDir(skill, frontmatter, "skills"));
    }

    return files;
  },

  skillInstallDir(scope: InstallScope, name: string): string {
    const root =
      scope === "global"
        ? join(homedir(), ".pi", "agent", "skills")
        : join(".pi", "skills");
    return join(root, name);
  },
};

function formatAuthor(a: NonNullable<Plugin["author"]>): string {
  let s = a.name;
  if (a.email) s += ` <${a.email}>`;
  if (a.url) s += ` (${a.url})`;
  return s;
}
