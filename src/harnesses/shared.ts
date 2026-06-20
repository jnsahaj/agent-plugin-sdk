import type { OutputFile, Skill } from "../types.js";
import { renderFrontmatterDoc } from "../util/frontmatter.js";

/**
 * Emit a skill directory: the `SKILL.md` (with the harness-specific frontmatter
 * passed in) plus any bundled resource files, all under `<dirPrefix>/<name>/`.
 *
 * Each harness decides which frontmatter fields it recognizes and passes the
 * resulting object here; the body, directory layout, and resource handling are
 * identical everywhere, so they live in one place.
 */
export function emitSkillDir(
  skill: Skill,
  frontmatter: Record<string, unknown>,
  dirPrefix: string,
): OutputFile[] {
  const base = `${dirPrefix}/${skill.name}`;
  const files: OutputFile[] = [
    {
      path: `${base}/SKILL.md`,
      content: renderFrontmatterDoc(frontmatter, skill.instructions),
    },
  ];
  for (const res of skill.resources ?? []) {
    files.push({
      path: `${base}/${res.path}`,
      content: res.content,
      executable: res.executable,
    });
  }
  return files;
}

/** Serialize a manifest object to pretty JSON with a trailing newline. */
export function json(data: unknown): string {
  return JSON.stringify(data, null, 2) + "\n";
}

/**
 * Emit a command markdown file (`<dirPrefix>/<name>.md`) with the harness's
 * frontmatter and a body. The body is taken as-is; callers transform argument
 * tokens first where needed.
 */
export function emitCommandFile(
  name: string,
  frontmatter: Record<string, unknown>,
  body: string,
  dirPrefix: string,
): OutputFile {
  return {
    path: `${dirPrefix}/${name}.md`,
    content: renderFrontmatterDoc(frontmatter, body),
  };
}

/**
 * Rewrite portable 1-based positional argument tokens (`$1`, `$2`, …) to Claude
 * Code's 0-based explicit form (`$ARGUMENTS[0]`, `$ARGUMENTS[1]`, …).
 *
 * Claude treats `$1` as the *second* argument (0-based), while Codex/Pi/OpenCode
 * treat it as the first. Authors write 1-based; only Claude needs translation so
 * `$1` means "first argument" on every harness.
 *
 * `$ARGUMENTS`, escaped `\$1`, and `$$1` are left untouched.
 */
export function rewriteArgsToZeroBased(body: string): string {
  return body.replace(/(?<![\\\w$])\$([1-9]\d*)\b/g, (_m, digits: string) => {
    const n = Number.parseInt(digits, 10);
    return `$ARGUMENTS[${n - 1}]`;
  });
}
