#!/usr/bin/env node
import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { HarnessId, Plugin } from "./types.js";
import { allHarnessIds } from "./harnesses/index.js";
import { build } from "./build.js";
import { installSkills } from "./install.js";
import { writeTree } from "./util/fs.js";
import { PluginValidationError } from "./validate.js";

const HELP = `agent-plugin — write a plugin once, ship it to every agent harness

Usage:
  agent-plugin build   [plugin] [options]   Compile to native artifacts under an output dir
  agent-plugin install [plugin] [options]   Install skills into local harness dirs
  agent-plugin check   [plugin]             Validate a plugin definition

Arguments:
  plugin   Path to a plugin definition module (default: ./plugin.ts, ./plugin.js,
           ./agent-plugin.config.ts). Must default-export a definePlugin(...) result.

Options:
  --target, -t <ids>   Comma-separated harnesses: ${allHarnessIds.join(", ")} (default: all)
  --out, -o <dir>      Output dir for build (default: ./.aps-out)
  --global, -g         install: write to ~ global harness dirs instead of project
  --dry-run            install: print what would be written without writing
  --help, -h           Show this help

Examples:
  agent-plugin build
  agent-plugin build ./my-plugin.ts -t claude,codex -o dist
  agent-plugin install -t opencode
  agent-plugin install --global
`;

interface Args {
  command?: string;
  plugin?: string;
  targets?: HarnessId[];
  out?: string;
  global?: boolean;
  dryRun?: boolean;
  help?: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {};
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    switch (a) {
      case "--help":
      case "-h":
        args.help = true;
        break;
      case "--global":
      case "-g":
        args.global = true;
        break;
      case "--dry-run":
        args.dryRun = true;
        break;
      case "--target":
      case "-t":
        args.targets = parseTargets(argv[++i]);
        break;
      case "--out":
      case "-o":
        args.out = argv[++i];
        break;
      default:
        if (a.startsWith("--target=")) args.targets = parseTargets(a.slice(9));
        else if (a.startsWith("-o=") || a.startsWith("--out="))
          args.out = a.split("=")[1];
        else positionals.push(a);
    }
  }
  args.command = positionals[0];
  args.plugin = positionals[1];
  return args;
}

function parseTargets(value: string | undefined): HarnessId[] {
  if (!value) fail("--target requires a value");
  const ids = value!.split(",").map((s) => s.trim()) as HarnessId[];
  for (const id of ids) {
    if (!allHarnessIds.includes(id)) {
      fail(`Unknown harness "${id}". Supported: ${allHarnessIds.join(", ")}`);
    }
  }
  return ids;
}

const DEFAULT_PLUGIN_FILES = [
  "plugin.ts",
  "plugin.js",
  "plugin.mjs",
  "agent-plugin.config.ts",
  "agent-plugin.config.js",
];

function resolvePluginPath(explicit?: string): string {
  if (explicit) {
    const p = isAbsolute(explicit) ? explicit : resolve(process.cwd(), explicit);
    if (!existsSync(p)) fail(`Plugin file not found: ${p}`);
    return p;
  }
  for (const name of DEFAULT_PLUGIN_FILES) {
    const p = join(process.cwd(), name);
    if (existsSync(p)) return p;
  }
  fail(
    `No plugin file given and none of ${DEFAULT_PLUGIN_FILES.join(", ")} found in ${process.cwd()}.\n` +
      `Pass a path: agent-plugin build ./my-plugin.ts`,
  );
}

async function loadPlugin(path: string): Promise<Plugin> {
  let mod: { default?: Plugin };
  try {
    mod = await import(pathToFileURL(path).href);
  } catch (err) {
    if (path.endsWith(".ts")) {
      fail(
        `Failed to import ${path}.\n` +
          `TypeScript plugin files must be run with a TS loader — try:\n` +
          `  npx tsx node_modules/.bin/agent-plugin ...   or   tsx your CLI wrapper\n` +
          `Original error: ${(err as Error).message}`,
      );
    }
    throw err;
  }
  const plugin = mod.default;
  if (!plugin || typeof plugin !== "object") {
    fail(
      `${path} must \`export default\` a plugin (the result of definePlugin(...)).`,
    );
  }
  return plugin!;
}

function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || !args.command) {
    console.log(HELP);
    process.exit(args.command ? 0 : args.help ? 0 : 1);
  }

  const pluginPath = resolvePluginPath(args.plugin);
  let plugin: Plugin;
  try {
    plugin = await loadPlugin(pluginPath);
  } catch (err) {
    fail((err as Error).message);
  }

  try {
    switch (args.command) {
      case "build":
        runBuild(plugin!, args);
        break;
      case "install":
        runInstall(plugin!, args);
        break;
      case "check":
        runCheck(plugin!);
        break;
      default:
        fail(`Unknown command "${args.command}". Run --help.`);
    }
  } catch (err) {
    if (err instanceof PluginValidationError) {
      fail(err.message);
    }
    throw err;
  }
}

function runBuild(plugin: Plugin, args: Args): void {
  const outDir = args.out ?? ".aps-out";
  const builds = build(plugin, { targets: args.targets });
  console.log(`\n  ${bold(plugin.id)} → ${outDir}/\n`);
  for (const b of builds) {
    const root = join(process.cwd(), outDir, b.harness);
    writeTree(root, b.files);
    console.log(`  ${tick()} ${pad(b.harness)} ${b.files.length} files`);
  }
  console.log(`\n  Built ${builds.length} harness target(s).\n`);
}

function runInstall(plugin: Plugin, args: Args): void {
  const scope = args.global ? "global" : "project";
  const installed = installSkills(plugin, {
    targets: args.targets,
    scope,
    dryRun: args.dryRun,
  });
  const verb = args.dryRun ? "Would install" : "Installed";
  console.log(`\n  ${bold(plugin.id)} — ${verb} (${scope})\n`);
  if (installed.length === 0) {
    console.log("  (no skills or commands in this plugin)\n");
    return;
  }
  for (const r of installed) {
    const dest =
      r.files.length === 0
        ? dim("(skipped)")
        : r.kind === "skill"
          ? dirname(r.files[0] ?? "")
          : r.files[0];
    const mark = r.files.length === 0 ? warn() : tick();
    console.log(
      `  ${mark} ${pad(r.harness)} ${pad6(r.kind)} ${r.name} → ${dest}`,
    );
    if (r.note) console.log(`           ${dim("↳ " + r.note)}`);
  }
  console.log("");
}

function runCheck(plugin: Plugin): void {
  // build() validates; if we got here the plugin already loaded, so validate explicitly.
  build(plugin, { targets: [allHarnessIds[0]!] });
  const skills = plugin.skills?.length ?? 0;
  const commands = plugin.commands?.length ?? 0;
  const mcp = Object.keys(plugin.mcpServers ?? {}).length;
  const agents = plugin.subagents?.length ?? 0;
  const hooks = plugin.hooks?.length ?? 0;
  const ctx = plugin.instructions?.trim() ? "with instructions" : "no instructions";
  console.log(
    `  ${tick()} ${bold(plugin.id)} is valid (${skills} skill(s), ${commands} command(s), ${agents} subagent(s), ${hooks} hook(s), ${mcp} MCP server(s), ${ctx}).`,
  );
}

const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const tick = () => `\x1b[32m✓\x1b[0m`;
const warn = () => `\x1b[33m∅\x1b[0m`;
const pad = (s: string) => s.padEnd(10);
const pad6 = (s: string) => s.padEnd(7);

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
