# planreview — a full-feature example

A plannotator-scale plugin authored **once** that compiles to native artifacts for
Claude Code, Codex, Pi, and OpenCode. It exercises every SDK feature.

- [`plugin.ts`](plugin.ts) — the single portable definition (skills, commands, subagents,
  hooks, MCP, instructions, custom tools, marketplace).
- [`tools.mjs`](tools.mjs) — the shared tool handlers (`review_diff`, `annotate_file`),
  written once and wired into every harness's runtime.

## Generate it

```bash
npx tsx node_modules/.bin/agent-plugin build examples/planreview/plugin.ts -o examples/planreview/dist
```

## What each harness gets

| Feature | Claude | Codex | Pi | OpenCode |
|---|---|---|---|---|
| Instructions | `CLAUDE.md` | `AGENTS.md` | `AGENTS.md` | `AGENTS.md` |
| Skill | `skills/diff-review/` | `skills/…` | `skills/…` | `skills/…` |
| Commands | `commands/*.md` | `prompts/*.md` | `prompts/*.md` | `commands/*.md` |
| Subagent | `agents/pr-reviewer.md` | `agents/pr-reviewer.toml` | *note* | `agents/pr-reviewer.md` |
| Hooks | `hooks/hooks.json` | `hooks/hooks.json` + README | *note* | *note* |
| Custom tools | MCP server + `.mcp.json` | MCP server + `.mcp.json` | `extension.ts` | `plugin.ts` |
| MCP (github) | `.mcp.json` | `.mcp.json` | *note* | `opencode.json` |
| Marketplace | `marketplace.json` | — | — | — |

The Pi target is a complete `pi-package`: its `package.json` wires `skills`, `prompts`,
and `extensions`, with `*_NOTE.md` files honestly flagging what Pi can't do declaratively
(MCP, subagents, hooks — all code-only there).

## The shared tools really run

The `tools.mjs` handlers are compiled into an MCP stdio server for Claude/Codex. Ship
`tools.mjs` next to the generated plugin root and the server runs with plain `node`:

```bash
cp examples/planreview/tools.mjs examples/planreview/dist/claude/tools.mjs
node examples/planreview/dist/claude/mcp/server.mjs   # speaks MCP over stdio
```

In Pi and OpenCode the same handlers run via the generated `extension.ts` / `plugin.ts`.
