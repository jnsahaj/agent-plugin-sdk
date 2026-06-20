import type { HarnessId, Hook, McpServer, OutputFile, Plugin } from "../types.js";

/** Where a generated artifact gets installed for a given install scope. */
export type InstallScope = "project" | "global";

/**
 * A target harness. Each implementation owns *all* knowledge about one harness:
 * how to translate portable features into that harness's native files, and where
 * those files get installed.
 *
 * Adding a new feature (commands, hooks, mcp…) means extending {@link emit} for
 * each harness — the per-harness translation logic stays colocated here rather
 * than scattered across feature modules.
 */
export interface Harness {
  readonly id: HarnessId;
  /** Human-readable name for CLI output. */
  readonly displayName: string;

  /**
   * Translate a (already-validated) plugin into a native artifact tree. Returned
   * paths are relative to this harness's output root (`<outDir>/<id>/`).
   */
  emit(plugin: Plugin): OutputFile[];

  /**
   * The directory a generated skill should be copied into when installing
   * locally. `name` is the skill name. Returns an absolute path.
   */
  skillInstallDir(scope: InstallScope, name: string): string;

  /**
   * Absolute path of the `<name>.md` file a generated command installs to, or
   * `null` if this harness cannot install commands at the requested scope.
   */
  commandInstallPath(scope: InstallScope, name: string): string | null;

  /**
   * True when this harness only supports global (home-dir) command install —
   * e.g. Codex custom prompts live in `~/.codex/prompts/` and are never
   * project-scoped. Used to warn when a project install is requested.
   */
  readonly commandsGlobalOnly?: boolean;

  /**
   * How MCP servers merge into a standalone (non-plugin) config file for this
   * harness, or `null` when MCP can't be installed standalone (Codex: must ship
   * inside a bundled plugin; Pi: no native MCP). Returns the target config path,
   * the JSON key to merge servers under, and the native entry converter.
   */
  mcpInstall(scope: InstallScope): {
    path: string;
    mergeKey: string;
    convert: (server: McpServer) => Record<string, unknown>;
    /** Extra top-level keys to set if the file is created fresh (e.g. $schema). */
    defaults?: Record<string, unknown>;
  } | null;

  /** Human-readable reason MCP can't be installed standalone, when `mcpInstall` is null. */
  readonly mcpInstallNote?: string;

  /** Native instruction filename for this harness: `CLAUDE.md` or `AGENTS.md`. */
  readonly contextFileName: string;

  /** Absolute path of the instruction file plugin context merges into. */
  contextInstallPath(scope: InstallScope): string;

  /**
   * Absolute path the generated subagent file installs to, or `null` if this
   * harness has no subagent concept (Pi). Includes the right extension.
   */
  subagentInstallPath(scope: InstallScope, name: string): string | null;

  /** Reason subagents can't be installed, when `subagentInstallPath` is null. */
  readonly subagentNote?: string;

  /**
   * Build this harness's native hook config (`{ hooks: { … } }`) from portable
   * hooks, or `null` if the harness has no declarative hooks (Pi, OpenCode).
   */
  buildHookConfig(hooks: Hook[]): { hooks: Record<string, unknown[]> } | null;

  /**
   * The config file hooks merge into for a standalone install (Claude
   * `settings.json`, Codex `hooks.json`), or `null` when hooks are code-only.
   */
  hookInstall(scope: InstallScope): string | null;

  /** Reason hooks can't be installed declaratively, when `hookInstall` is null. */
  readonly hookInstallNote?: string;
}
