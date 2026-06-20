import type { HarnessId, OutputFile, Plugin } from "./types.js";
import { allHarnessIds, getHarness } from "./harnesses/index.js";
import { validatePlugin } from "./validate.js";

/** The generated artifacts for a single harness. */
export interface HarnessBuild {
  harness: HarnessId;
  /** Files relative to this harness's output root. */
  files: OutputFile[];
}

export interface BuildOptions {
  /** Which harnesses to target. Defaults to all supported. */
  targets?: HarnessId[];
}

/**
 * Compile a portable plugin into in-memory artifact trees, one per target
 * harness. Pure: does not touch the filesystem — see `writeBuild` (CLI) for that.
 *
 * Validates the plugin first and throws {@link PluginValidationError} on any
 * problem.
 */
export function build(plugin: Plugin, options: BuildOptions = {}): HarnessBuild[] {
  validatePlugin(plugin);
  const targets = options.targets ?? allHarnessIds;
  return targets.map((id) => ({
    harness: id,
    files: getHarness(id).emit(plugin),
  }));
}
