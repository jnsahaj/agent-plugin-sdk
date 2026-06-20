import { homedir } from "node:os";
import { join } from "node:path";
import type { OutputFile, Plugin } from "../types.js";
import { compact } from "../util/frontmatter.js";
import type { Harness, InstallScope } from "./types.js";
import {
  emitCommandFile,
  emitContextFile,
  emitSkillDir,
  json,
} from "./shared.js";
import { piExtensionEntry } from "./tools.js";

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

  contextFileName: "AGENTS.md",

  emit(plugin: Plugin): OutputFile[] {
    const files: OutputFile[] = [];
    const hasSkills = (plugin.skills ?? []).length > 0;
    const hasCommands = (plugin.commands ?? []).length > 0;
    const hasTools = !!plugin.tools;

    if (plugin.instructions?.trim()) {
      files.push(
        emitContextFile(plugin.id, plugin.instructions, this.contextFileName),
      );
    }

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
            extensions: hasTools ? ["./extension.ts"] : undefined,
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

    // Pi has no subagent concept (explicit design choice). Emit a note naming the
    // agents rather than a broken artifact; the nearest portable analog is a skill.
    if ((plugin.subagents ?? []).length > 0) {
      const names = plugin.subagents!.map((a) => a.name);
      files.push({
        path: "SUBAGENTS_NOTE.md",
        content:
          `# Subagents not emitted for Pi\n\n` +
          `Pi has no subagent concept ("No sub-agents" — by design). These agents ` +
          `were defined but have no native Pi artifact:\n\n` +
          names.map((n) => `- \`${n}\``).join("\n") +
          `\n\nPort agent-like behavior to a Pi **skill**, or build sub-loops with a ` +
          `TypeScript extension. See the Pi README's "What Pi skips" section.\n`,
      });
    }

    // Custom tools: emit a Pi extension entry that registers them via the shared
    // runtime adapter. The handler logic lives in the user's tools module.
    if (hasTools) {
      files.push({
        path: "extension.ts",
        content: piExtensionEntry(plugin.tools!.module),
      });
    }

    // Pi hooks are TypeScript (`pi.on(event, ...)`), not declarative config, so
    // there's no static artifact to emit. Note the intended hooks for the author.
    if ((plugin.hooks ?? []).length > 0) {
      const lines = plugin.hooks!.map(
        (h) => `- \`${h.event}\`${h.matcher ? ` (${h.matcher})` : ""} → \`${typeof h.command === "string" ? h.command : h.command.bash}\``,
      );
      files.push({
        path: "HOOKS_NOTE.md",
        content:
          `# Hooks not emitted for Pi\n\n` +
          `Pi hooks are TypeScript event handlers (\`pi.on(...)\` in an extension), ` +
          `not declarative config. Implement these in your extension's \`index.ts\`:\n\n` +
          lines.join("\n") +
          `\n\nSee the Pi extensions docs for the event names and handler signatures.\n`,
      });
    }

    // Pi has no native, config-file MCP mechanism — MCP tools are bridged in via
    // a TypeScript extension (pi.registerTool). We cannot emit a static artifact
    // Pi will load, so we leave a note naming the servers and the integration path
    // rather than silently dropping them.
    if (plugin.mcpServers && Object.keys(plugin.mcpServers).length > 0) {
      const names = Object.keys(plugin.mcpServers);
      files.push({
        path: "MCP_NOTE.md",
        content:
          `# MCP servers not emitted for Pi\n\n` +
          `Pi has no native MCP config. The following server(s) were defined in the ` +
          `plugin but cannot be installed as a static artifact:\n\n` +
          names.map((n) => `- \`${n}\``).join("\n") +
          `\n\nTo use MCP tools in Pi, install an MCP bridge extension ` +
          `(e.g. \`pi-mcp-extension\`) which connects to the server and exposes its ` +
          `tools via \`pi.registerTool\`. See https://github.com/earendil-works/pi/issues/563.\n`,
      });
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

  mcpInstall: () => null,
  mcpInstallNote:
    "Pi has no native MCP. Install an MCP bridge extension (e.g. pi-mcp-extension) to expose MCP tools.",

  contextInstallPath(scope: InstallScope): string {
    return scope === "global"
      ? join(homedir(), ".pi", "agent", "AGENTS.md")
      : join("AGENTS.md");
  },

  subagentInstallPath: () => null,
  subagentNote:
    "Pi has no subagent concept. Port the behavior to a Pi skill or a TS extension.",

  buildHookConfig: () => null,
  hookInstall: () => null,
  hookInstallNote:
    "Pi hooks are TypeScript (`pi.on(...)`) — implement them in an extension; see createHook in this SDK.",
};

function formatAuthor(a: NonNullable<Plugin["author"]>): string {
  let s = a.name;
  if (a.email) s += ` <${a.email}>`;
  if (a.url) s += ` (${a.url})`;
  return s;
}
