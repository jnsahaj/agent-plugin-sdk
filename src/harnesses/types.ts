import type { HarnessId, OutputFile, Plugin } from "../types.js";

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
}
