import { homedir } from "node:os";
import { join } from "node:path";
import type { OutputFile, Plugin } from "../types.js";
import { compact } from "../util/frontmatter.js";
import type { Harness, InstallScope } from "./types.js";
import { emitCommandFile, emitSkillDir, json } from "./shared.js";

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
    const hasSkills = (plugin.skills ?? []).length > 0;
    const hasCommands = (plugin.commands ?? []).length > 0;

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
          // Pi auto-discovers a prompts/ dir as slash commands and skills/ as skills.
          pi: compact({
            skills: hasSkills ? ["./skills"] : undefined,
            prompts: hasCommands ? ["./prompts"] : undefined,
          }),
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

    // Pi prompt templates are natively 1-based, so the body passes through.
    for (const command of plugin.commands ?? []) {
      const frontmatter = compact({
        description: command.description,
        "argument-hint": command.argumentHint,
      });
      files.push(
        emitCommandFile(command.name, frontmatter, command.body, "prompts"),
      );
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

  commandInstallPath(scope: InstallScope, name: string): string {
    const root =
      scope === "global"
        ? join(homedir(), ".pi", "agent", "prompts")
        : join(".pi", "prompts");
    return join(root, `${name}.md`);
  },
};

function formatAuthor(a: NonNullable<Plugin["author"]>): string {
  let s = a.name;
  if (a.email) s += ` <${a.email}>`;
  if (a.url) s += ` (${a.url})`;
  return s;
}
