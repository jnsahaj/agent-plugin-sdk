# agent-plugin-sdk

THIS PROJECT IS EXPERIMENTAL AND MIGHT NOT WORK AS EXPECTED

**Write a plugin once. Ship it to every agent harness.**

Each coding agent — Claude Code, Codex, Pi, OpenCode — has its own plugin system,
its own file layout, its own frontmatter rules. Authoring the same skill four times
and keeping them in sync is busywork.

`agent-plugin-sdk` lets you define your plugin **once** in TypeScript and compiles it
to the **native installable artifacts** each harness expects. No runtime, no wrapper —
the output is exactly the files those harnesses load on their own.

```ts
import { definePlugin, defineSkill } from "agent-plugin-sdk";

export default definePlugin({
  id: "git-helper",
  description: "Helpers for reviewing and committing changes in a git repo.",
  skills: [
    defineSkill({
      name: "diff-review",
      description:
        "Summarize and risk-flag uncommitted changes. Use when the user asks what changed or wants a commit message.",
      allowedTools: ["Bash(git diff *)", "Bash(git status *)"],
      instructions: `Run \`git diff HEAD\` and summarize the changes in 2-4 bullets, flagging anything risky.`,
    }),
  ],
});
```

```bash
agent-plugin build      # → .aps-out/{claude,codex,pi,opencode}/  native trees
agent-plugin install    # → drops skills into your local harness dirs
```

## Why

This is the "AI SDK for agent plugins": one portable definition, a small set of typed
helpers (`definePlugin`, `defineSkill`), and a compiler that knows the quirks of each
target — which frontmatter fields each harness recognizes, its `name` rules, where its
plugin manifest lives, and where skills get installed.

You get one source of truth and four correct outputs.

## Common denominator + bespoke

Harnesses share a common feature set, but each also diverges — Pi has no subagents, no
declarative hooks, no native MCP; OpenCode's hooks are code, not config. The SDK borrows
[ai-sdk](https://ai-sdk.dev)'s three primitives for exactly this problem:

- **A capability map.** Every harness declares which portable features it `supports`. It's
  the single source of truth — `supportMatrix()` reads straight off it:

  | feature | Claude | Codex | Pi | OpenCode |
  |---|:-:|:-:|:-:|:-:|
  | instructions / skills / commands / tools | ✅ | ✅ | ✅ | ✅ |
  | subagents | ✅ | ✅ | — | ✅ |
  | hooks | ✅ | ✅ | — | — |
  | mcpServers | ✅ | ✅ | — | ✅ |

- **Structured warnings, never silent drops or throws.** When a target can't represent a
  feature, `build` returns a `BuildWarning` (the analog of ai-sdk's `result.warnings`) and
  keeps going — nothing is written into the artifact tree, the way it should be:

  ```
  pi   7 files (3 warnings)
    ∅ subagents (pr-reviewer): Pi has no subagent concept — port it to a skill or extension.
    ∅ hooks (pre-tool-use:ExitPlanMode): Pi hooks are TypeScript (`pi.on(...)`) — …
    ∅ mcpServers (github): Pi has no native MCP — use an MCP bridge extension.
  ```

- **One namespaced escape hatch.** Per-harness knobs ride a `harness` bag keyed by harness
  id — our analog of ai-sdk `providerOptions`. Each target reads only its own typed key
  (see subagents below). A *structurally invalid* plugin still throws; a *capability gap*
  only warns.

Internally the driver (`emitFor`) does the gating centrally: it projects each plugin down
to a harness's supported features and produces the warnings, so each harness emitter is a
pure portable→native translator — the same split as ai-sdk's `ai` package vs a provider.

## Install

```bash
npm i -D agent-plugin-sdk     # or pnpm / bun
```

The CLI loads a TypeScript plugin file directly. Run it through a TS loader:

```bash
npx tsx node_modules/.bin/agent-plugin build ./plugin.ts
```

(Plain `.js`/`.mjs` plugin files work with `node` and need no loader.)

## CLI

```
agent-plugin build   [plugin] [options]   Compile to native artifacts under an output dir
agent-plugin install [plugin] [options]   Install skills into local harness dirs
agent-plugin check   [plugin]             Validate a plugin definition

Options:
  --target, -t <ids>   Comma-separated: claude, codex, pi, opencode (default: all)
  --out, -o <dir>      Output dir for build (default: ./.aps-out)
  --global, -g         install: write to ~ global harness dirs instead of project
  --dry-run            install: print what would be written without writing
```

If you omit `[plugin]`, the CLI looks for `plugin.ts`, `plugin.js`, or
`agent-plugin.config.ts` in the current directory.

## Features

### Skills ✅

Every supported harness reads the Anthropic [Agent Skills](https://agentskills.io)
`SKILL.md` format. One `defineSkill(...)` compiles to all of them, emitting only the
frontmatter fields each harness actually recognizes:

| | Claude Code | Codex | Pi | OpenCode |
|---|---|---|---|---|
| Skill file | `skills/<n>/SKILL.md` | `skills/<n>/SKILL.md` | `skills/<n>/SKILL.md` | `skills/<n>/SKILL.md` |
| Plugin manifest | `.claude-plugin/plugin.json` | `.codex-plugin/plugin.json` | `package.json` (`pi-package`) | `aps.json` (informational) |
| `allowed-tools` | ✅ | — | ✅ | — |
| `disable-model-invocation` | — | — | ✅ | — |
| `metadata` | — | — | ✅ | ✅ |
| Install dir (project) | `.claude/skills/` | `.agents/skills/` | `.pi/skills/` | `.opencode/skills/` |

The skill **body** is byte-identical across all four; only the frontmatter and the
surrounding packaging differ.

**Verified live:** generated skills are accepted by Pi's own skill parser (zero
diagnostics) and discovered by OpenCode's running server, in addition to matching the
documented Claude Code and Codex formats.

### Slash commands ✅

One `defineCommand(...)` compiles to each harness's native command/prompt file.

| | Claude Code | Codex | Pi | OpenCode |
|---|---|---|---|---|
| File | `commands/<n>.md` | `prompts/<n>.md` | `prompts/<n>.md` | `commands/<n>.md` |
| Bundled in plugin | ✅ | ❌ (home-only) | ✅ (`pi.prompts`) | ✅ |
| `allowed-tools` | ✅ | — | — | — |
| `model` | ✅ | — | — | ✅ |
| Install (project) | `.claude/commands/` | `~/.codex/prompts/` * | `.pi/prompts/` | `.opencode/commands/` |

\* Codex custom prompts are **global-only** and can't ship inside a plugin — the SDK
installs them to `~/.codex/prompts/` and tells you so.

**Per-command model** (Claude / OpenCode only) rides the `harness` bag, same as
subagents — model ids diverge across harnesses, so each target reads its own key:
`harness: { claude: { model: "sonnet" }, opencode: { model: "anthropic/claude-sonnet-4" } }`.

**Portable arguments:** write `$ARGUMENTS` (all args, identical everywhere) and `$1`,
`$2`, … (1-based positional). Claude Code is natively 0-based, so the SDK rewrites
`$1`→`$ARGUMENTS[0]` for Claude automatically — your `$1` means "first argument" on
every harness.

**Verified live:** generated commands are parsed by Pi's own template loader (and its
argument substitution expands `$1`/`$ARGUMENTS` correctly) and discovered by OpenCode's
running server.

### MCP servers ✅

One `mcpServers` map compiles to each harness's native MCP config — and handles the
big nuance that **Pi has no native MCP**.

| | Claude Code | Codex | Pi | OpenCode |
|---|---|---|---|---|
| Artifact | `.mcp.json` | `.mcp.json` + manifest ref | *warning* | `opencode.json` (`mcp`) |
| Wrapper key | `mcpServers` | direct map | — | `mcp` |
| `type` discriminator | `stdio`/`http` | none (inferred) | — | `local`/`remote` |
| Remote headers key | `headers` | `http_headers` | — | `headers` |
| stdio command | string + `args` | string + `args` | — | **array** (`command:[…]`) |
| env key | `env` | `env` | — | `environment` |

```ts
mcpServers: {
  github: {
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    env: { GITHUB_TOKEN: "${GITHUB_TOKEN}" },
  },
  api: { transport: "http", url: "https://api.example.com/mcp", headers: { Authorization: "Bearer …" } },
}
```

`build` emits the native config for each. `install` merges MCP into a standalone config
where one genuinely works (Claude `.mcp.json`, OpenCode `opencode.json`) — preserving
your other keys, idempotent, and refusing to clobber a config it can't parse. Codex MCP
ships via the bundled plugin; Pi (no native MCP) emits an `unsupported-feature` warning
pointing at an MCP bridge extension.

**Verified live:** OpenCode's running server parses the generated `opencode.json` `mcp`
config exactly as emitted.

### Instructions / context files ✅

A plugin-level `instructions` string compiles to each harness's native instruction file
— `CLAUDE.md` for Claude Code (it reads *only* `CLAUDE.md`, never `AGENTS.md`), and
`AGENTS.md` for Codex, Pi, and OpenCode.

```ts
definePlugin({
  id: "house-rules",
  description: "Project conventions.",
  instructions: "## Git\n- Branch off main; never commit to it directly.",
});
```

`install` merges the instructions as an **id-keyed block** into the target file —
idempotent (re-install replaces the block, no duplication), preserves the rest of the
file, and lets multiple plugins coexist. Codex, Pi, and OpenCode share one project
`AGENTS.md`, so a single block serves all three.

### Subagents ✅

One `defineSubagent(...)` compiles to each harness's native agent definition — and the
formats diverge a lot:

| | Claude Code | Codex | Pi | OpenCode |
|---|---|---|---|---|
| Artifact | `agents/<n>.md` | `agents/<n>.toml` | *warning* | `agents/<n>.md` |
| Format | md + frontmatter | **TOML** | — | md + frontmatter |
| System prompt | md body | `developer_instructions` | — | md body |
| `tools` | ✅ (comma list) | — | — | deprecated (omitted) |
| `mode` | — | — | — | `primary`/`subagent`/`all` |
| Install (project) | `.claude/agents/` | `.codex/agents/` | — | `.opencode/agents/` |

Model ids (and OpenCode's `mode`) are inherently provider-scoped, so they ride the
`harness` bag — each target reads only its own typed key (`ClaudeSubagentOptions`, …):

```ts
defineSubagent({
  name: "pr-reviewer",
  description: "Reviews a diff before a PR.",
  prompt: "You are a meticulous reviewer…",
  harness: {
    claude: { model: "opus" },
    codex: { model: "gpt-5.4-mini" },
    opencode: { model: "anthropic/claude-sonnet-4", mode: "primary" },
  },
});
```

**Pi has no subagent concept** (an explicit design choice) — it emits an
`unsupported-feature` warning pointing at skills/extensions instead of a broken file.

**Verified live:** the generated Codex `.toml` parses cleanly, and OpenCode's server
discovers the generated agent with `mode: subagent`.

### Hooks ✅

A portable `defineHook(...)` compiles to each harness's native declarative hook config.

| | Claude Code | Codex | Pi | OpenCode |
|---|---|---|---|---|
| Artifact | `hooks/hooks.json` (bundled) | `hooks/hooks.json` + flag README | *warning* | *warning* |
| Events | `PreToolUse`, `Stop`, … | `Stop`, … | `pi.on(...)` | plugin callbacks |

Portable events (`pre-tool-use`, `stop`, …) map to each harness's spelling. Where the
same intent wires to *different* native events (Claude `PermissionRequest`/`ExitPlanMode`
vs Codex `Stop`), the per-harness `harness` override absorbs it. `install` merges hooks
idempotently into `settings.json`/`hooks.json`. Pi/OpenCode hooks are TypeScript, so they
emit an `unsupported-feature` warning (and use the tool runtime below for shared logic).

### Custom tools — one handler, every harness ✅

This is the answer to the harnesses whose tools are **code, not config** (Pi extensions,
OpenCode plugins). Write the handler **once** against `agent-plugin-sdk/runtime`:

```ts
// tools.ts
import { defineTool, text } from "agent-plugin-sdk/runtime";
export default [
  defineTool({
    name: "echo",
    description: "Echo a message.",
    parameters: { type: "object", properties: { msg: { type: "string" } }, required: ["msg"] },
    execute: ({ msg }) => text(msg),
  }),
];
```

```ts
definePlugin({ id: "my-tools", description: "…", tools: { module: "./tools.ts" } });
```

The SDK generates the thin native glue per harness (all TypeScript) **and copies your
`tools.ts` into each output**, so the glue's `./tools` import resolves with no manual step:
- **Claude / Codex** → an MCP stdio server (`mcp/server.ts`) wired into `.mcp.json`, run via `tsx`.
- **Pi** → `extension.ts` that registers via `pi.registerTool` (the package declares the SDK dep).
- **OpenCode** → `plugin.ts` via the tool map.

Your logic lives in one module; the SDK emits the per-runtime registration. The MCP path
is verified live — a generated server answers a real `initialize`/`tools/list`/`tools/call`
JSON-RPC handshake.

### Test it locally — no publish ✅

Two ways to try a plugin before publishing anything:

- **`agent-plugin install`** drops skills, commands, agents, hooks, MCP, and instructions
  straight into your project's local harness dirs (`.claude/`, `.opencode/`, `.pi/`,
  `.codex/`) — open the harness and they're there.
- **`agent-plugin tools`** runs your `defineTool` handlers in-process — no harness, no MCP
  server, no publish:

  ```bash
  agent-plugin tools                                   # list the plugin's tools
  agent-plugin tools --call echo --args '{"msg":"hi"}' # invoke one, print the result
  ```

  The same path is a programmatic API for unit tests — `loadPluginTools(plugin, path)` +
  `callTool(tools, name, args)` / `listTools(tools)`.

### Marketplace ✅

Set `marketplace: { owner }` and the Claude target also emits
`.claude-plugin/marketplace.json` for `/plugin marketplace add`.

## Could it build [plannotator](https://github.com/backnotprop/plannotator)?

plannotator ships a `plannotator` CLI plus thin per-harness plugins. Its **declarative
plugin surface is now generable from one definition** — verified by regenerating its real
files byte-for-byte (normalized):

- ✅ `apps/hook/hooks/hooks.json` (Claude plan-mode hooks) — identical
- ✅ `.claude-plugin/marketplace.json` — identical
- ✅ `.claude-plugin/plugin.json`, CLI-invoking commands, Kiro-style skills/agents

Its **deep integrations** (the Pi extension, OpenCode plugin, Amp toolbox) are bespoke
application code that embeds the server — no plugin SDK generates those. But their *shared
tool logic* can now be written once against the runtime above instead of re-implemented
per harness. That's the honest boundary: the SDK generates the wiring; you still write the
app.

## API

```ts
import { definePlugin, defineSkill, build, installSkills } from "agent-plugin-sdk";

const builds = build(myPlugin, { targets: ["claude", "codex"] });
// → [{ harness, files: [{ path, content, executable? }], warnings: BuildWarning[] }]

installSkills(myPlugin, { scope: "global" });
```

Invalid definitions throw `PluginValidationError` listing **every** problem at once;
capability gaps (a feature a target can't represent) come back as `build`'s `warnings`,
never a throw and never a file. Inspect support up front with `supportMatrix()`.

## License

MIT
