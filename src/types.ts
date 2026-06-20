/**
 * Portable, harness-neutral plugin definition.
 *
 * You author one of these with {@link definePlugin}. The SDK compiles it down to
 * native installable artifacts for each supported harness (Claude Code, Codex,
 * Pi, OpenCode).
 *
 * The model is deliberately a *lowest-common-denominator + escape hatches* one:
 * fields here map cleanly onto every target. Harness-specific knobs live under
 * each feature's optional `harness` overrides rather than polluting the core.
 */

/** A file emitted into a generated plugin tree, path relative to the plugin root. */
export interface OutputFile {
  /** Path relative to the harness output root, using forward slashes. */
  path: string;
  content: string;
  /** Mark `true` for scripts that must be chmod +x on install. */
  executable?: boolean;
}

/** An extra file bundled alongside a skill (a reference doc, a helper script…). */
export interface SkillResource {
  /** Path relative to the skill directory, e.g. `references/api.md` or `scripts/run.py`. */
  path: string;
  content: string;
  executable?: boolean;
}

/**
 * A portable Agent Skill.
 *
 * Every supported harness reads the Anthropic "Agent Skills" `SKILL.md` format
 * (YAML frontmatter + markdown body), so a single skill definition maps to all
 * of them. Fields that a given harness does not recognize are simply omitted
 * from that harness's generated frontmatter.
 */
export interface Skill {
  /**
   * Skill identifier. Becomes the directory name and (where supported) the
   * invocation command. Must be kebab-case: lowercase letters, digits and
   * single hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`), max 64 chars.
   */
  name: string;
  /**
   * What the skill does and, crucially, *when* it should trigger. This is the
   * text the agent reads to decide whether to load the skill, so front-load the
   * trigger conditions. Max 1024 chars (the tightest limit across harnesses).
   */
  description: string;
  /**
   * The skill body: markdown instructions the agent follows once the skill is
   * activated. Becomes everything after the frontmatter in `SKILL.md`.
   */
  instructions: string;
  /**
   * Tools the skill is pre-approved to use, e.g. `["Bash(git add *)", "Read"]`.
   * Emitted where the harness supports an `allowed-tools` frontmatter field
   * (Claude Code, Pi); ignored elsewhere.
   */
  allowedTools?: string[];
  /**
   * When `true`, the agent may not auto-invoke the skill — only the user can.
   * Emitted where supported (Pi `disable-model-invocation`); ignored elsewhere.
   */
  disableModelInvocation?: boolean;
  /** SPDX license string, surfaced in frontmatter where the harness records it. */
  license?: string;
  /** Free-form metadata map, emitted where the harness supports it (OpenCode, Pi). */
  metadata?: Record<string, string>;
  /** Extra files bundled in the skill directory and referenced from the body. */
  resources?: SkillResource[];
}

/**
 * A portable custom slash command.
 *
 * Compiles to a native command/prompt markdown file in each harness. The body is
 * a prompt template the agent runs when the command is invoked.
 *
 * ## Argument templating (portable)
 * - `$ARGUMENTS` — all arguments as one string. **Identical on every harness** —
 *   prefer this.
 * - `$1`, `$2`, … — positional args, **1-based**. Authored 1-based here (matching
 *   Codex, Pi and OpenCode); the Claude Code emitter rewrites them to Claude's
 *   0-based form automatically, so `$1` means "first argument" everywhere.
 *
 * Harnesses also support `` !`shell` `` injection and `@file` references in the
 * body (Claude Code, OpenCode); those are passed through untouched.
 */
export interface Command {
  /** Command id. Becomes the filename and the `/`-invocation name. Kebab-case. */
  name: string;
  /** One-line summary shown in the command menu / used for auto-invocation. */
  description: string;
  /** The prompt template run when the command is invoked. See argument templating above. */
  body: string;
  /** Autocomplete hint for arguments, e.g. `[issue-number]` or `<pr-url>`. */
  argumentHint?: string;
  /**
   * Tools the command is pre-approved to use while running. Emitted where the
   * harness supports it (Claude Code `allowed-tools`); ignored elsewhere.
   */
  allowedTools?: string[];
  /** Model override for this command. Emitted where supported (Claude Code, OpenCode). */
  model?: string;
}

/** A local MCP server launched as a subprocess (stdio transport). */
export interface McpStdioServer {
  transport?: "stdio";
  /** Executable to run, e.g. `npx` or an absolute path. */
  command: string;
  args?: string[];
  /** Literal environment variables passed to the server process. */
  env?: Record<string, string>;
  cwd?: string;
}

/** A remote MCP server reached over streamable HTTP. */
export interface McpHttpServer {
  transport: "http";
  url: string;
  /** Static request headers, e.g. `{ Authorization: "Bearer ..." }`. */
  headers?: Record<string, string>;
}

/**
 * A portable MCP server definition.
 *
 * Compiles to each harness's native MCP config shape (Claude `.mcp.json`, Codex
 * `.mcp.json`, OpenCode `opencode.json` `mcp` key). **Pi has no native MCP** — the
 * SDK emits a note for Pi rather than a broken artifact.
 */
export type McpServer = McpStdioServer | McpHttpServer;

/** Author/publisher info recorded in generated plugin manifests. */
export interface PluginAuthor {
  name: string;
  email?: string;
  url?: string;
}

/**
 * The top-level portable plugin. Author this once; compile it everywhere.
 */
export interface Plugin {
  /**
   * Plugin id. Used as the generated package/plugin name. Must be kebab-case
   * (`^[a-z0-9]+(-[a-z0-9]+)*$`) — every target requires this for the package name.
   */
  id: string;
  /** Semver version string recorded in generated manifests. Defaults to `0.0.0`. */
  version?: string;
  /** One-line summary of the plugin, recorded in every generated manifest. */
  description: string;
  /**
   * Always-on context for the agent — compiled to the harness's native
   * instruction file (`CLAUDE.md` for Claude Code; `AGENTS.md` for Codex, Pi,
   * OpenCode). Markdown. Installed as an id-keyed block so it merges idempotently
   * with an existing instruction file and coexists with other plugins' blocks.
   */
  instructions?: string;
  author?: PluginAuthor;
  homepage?: string;
  license?: string;
  /** Agent Skills shipped by this plugin. */
  skills?: Skill[];
  /** Custom slash commands shipped by this plugin. */
  commands?: Command[];
  /** MCP servers bundled by this plugin, keyed by server name. */
  mcpServers?: Record<string, McpServer>;
}

/** Identifiers for the supported target harnesses. */
export type HarnessId = "claude" | "codex" | "pi" | "opencode";
