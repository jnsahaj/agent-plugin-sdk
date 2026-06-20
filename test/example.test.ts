import { describe, expect, it } from "vitest";
import { build } from "../src/index.js";
import type { HarnessId } from "../src/index.js";
import plugin from "../examples/planreview/plugin.js";

/** The full-feature example must keep generating a complete set per harness. */
const EXPECTED: Record<HarnessId, string[]> = {
  claude: [
    ".claude-plugin/plugin.json",
    ".claude-plugin/marketplace.json",
    "CLAUDE.md",
    "skills/diff-review/SKILL.md",
    "commands/planreview-annotate.md",
    "agents/pr-reviewer.md",
    "hooks/hooks.json",
    "mcp/server.mjs",
    ".mcp.json",
  ],
  codex: [
    ".codex-plugin/plugin.json",
    "AGENTS.md",
    "skills/diff-review/SKILL.md",
    "prompts/planreview-annotate.md",
    "agents/pr-reviewer.toml",
    "hooks/hooks.json",
    "mcp/server.mjs",
    ".mcp.json",
  ],
  pi: [
    "package.json",
    "AGENTS.md",
    "skills/diff-review/SKILL.md",
    "prompts/planreview-annotate.md",
    "extension.ts",
    "SUBAGENTS_NOTE.md",
    "HOOKS_NOTE.md",
    "MCP_NOTE.md",
  ],
  opencode: [
    "AGENTS.md",
    "skills/diff-review/SKILL.md",
    "commands/planreview-annotate.md",
    "agents/pr-reviewer.md",
    "plugin.ts",
    "opencode.json",
    "HOOKS_NOTE.md",
  ],
};

describe("planreview example generates a full set for every harness", () => {
  const builds = build(plugin);

  for (const [harness, expected] of Object.entries(EXPECTED) as [
    HarnessId,
    string[],
  ][]) {
    it(`${harness}: emits all expected artifacts`, () => {
      const paths = new Set(
        builds.find((b) => b.harness === harness)!.files.map((f) => f.path),
      );
      for (const p of expected) expect(paths, `${harness} missing ${p}`).toContain(p);
    });
  }

  it("Pi package.json wires skills, prompts, and the tools extension", () => {
    const pi = builds.find((b) => b.harness === "pi")!;
    const pkg = JSON.parse(
      pi.files.find((f) => f.path === "package.json")!.content,
    );
    expect(pkg.pi).toEqual({
      skills: ["./skills"],
      prompts: ["./prompts"],
      extensions: ["./extension.ts"],
    });
  });
});
