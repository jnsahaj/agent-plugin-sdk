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
