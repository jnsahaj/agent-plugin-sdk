import type { HarnessId } from "../types.js";
import type { Harness } from "./types.js";
import { claude } from "./claude.js";
import { codex } from "./codex.js";
import { pi } from "./pi.js";
import { opencode } from "./opencode.js";

export const harnesses: Record<HarnessId, Harness> = {
  claude,
  codex,
  pi,
  opencode,
};

export const allHarnessIds = Object.keys(harnesses) as HarnessId[];

export function getHarness(id: HarnessId): Harness {
  const h = harnesses[id];
  if (!h) {
    throw new Error(
      `Unknown harness "${id}". Supported: ${allHarnessIds.join(", ")}`,
    );
  }
  return h;
}

export { claude, codex, pi, opencode };
export type { Harness, InstallScope } from "./types.js";
