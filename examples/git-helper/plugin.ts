import { definePlugin, defineSkill } from "agent-plugin-sdk";

const diffReview = defineSkill({
  name: "diff-review",
  description:
    "Summarize and risk-flag uncommitted changes. Use when the user asks what changed, wants a commit message, or asks to review their working tree before committing.",
  allowedTools: ["Bash(git diff *)", "Bash(git status *)"],
  instructions: `## Goal
Give a tight, skimmable read on the current uncommitted changes.

## Steps
1. Run \`git status --short\` and \`git diff HEAD\`.
2. Summarize the changes in 2-4 bullets grouped by area.
3. Flag anything risky: secrets, large deletions, debug code, TODOs left behind.
4. If asked, propose a Conventional Commits message.

See [conventions](references/commit-style.md) for the commit format.`,
  resources: [
    {
      path: "references/commit-style.md",
      content: `# Commit style

Use Conventional Commits: \`type(scope): summary\`.
Types: feat, fix, docs, refactor, test, chore.
Keep the summary under 72 chars, imperative mood.
`,
    },
  ],
});

export default definePlugin({
  id: "git-helper",
  version: "1.0.0",
  description: "Skills for reviewing and committing changes in a git repo.",
  author: { name: "Sahaj Jain" },
  license: "MIT",
  skills: [diffReview],
});
