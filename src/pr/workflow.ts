import type { LlmHarness } from "../llm/claude.ts";

export type PrGitAdapter = {
  detectBaseBranch(): Promise<string>;
  getCurrentBranch?(): Promise<string>;
  getBranchDiff(baseBranch: string): Promise<string>;
  getBranchCommits(baseBranch: string): Promise<string[]>;
  getPrTemplate?(): Promise<string | undefined>;
  createPullRequest?(input: { title: string; body: string; baseBranch: string }): Promise<void>;
};

export type PrWorkflowResult = {
  baseBranch: string;
  title: string;
  body: string;
  issueRefs: string[];
  closingRefs: string[];
  dryRun: boolean;
};

export async function draftPullRequest(input: {
  git: PrGitAdapter;
  harness: LlmHarness;
  baseBranch?: string;
  closes?: string[];
  dryRun?: boolean;
}): Promise<PrWorkflowResult> {
  const baseBranch = input.baseBranch ?? (await input.git.detectBaseBranch());
  const [diff, commits] = await Promise.all([
    input.git.getBranchDiff(baseBranch),
    input.git.getBranchCommits(baseBranch),
  ]);
  const currentBranch = input.git.getCurrentBranch ? await input.git.getCurrentBranch() : "";
  const prTemplate = input.git.getPrTemplate ? await input.git.getPrTemplate() : undefined;
  const issueRefs = uniqueIssueRefs([currentBranch, ...commits].join("\n"));
  const draft = await input.harness.complete({
    model: "sonnet",
    prompt: [
      `Draft a pull request title and body for base branch ${baseBranch}.`,
      "Non-closing issue refs:",
      ...(issueRefs.length > 0 ? issueRefs : ["none"]),
      "Closing issue refs:",
      ...(input.closes && input.closes.length > 0 ? input.closes : ["none"]),
      "PR template:",
      prTemplate ?? "none",
      "Commits:",
      ...commits,
      "Diff:",
      diff,
    ].join("\n"),
  });
  const { title, body } = parseDraft(draft);

  if (!input.dryRun && input.git.createPullRequest) {
    await input.git.createPullRequest({ title, body, baseBranch });
  }

  return {
    baseBranch,
    title,
    body,
    issueRefs,
    closingRefs: input.closes ?? [],
    dryRun: input.dryRun ?? false,
  };
}

function parseDraft(draft: string): { title: string; body: string } {
  const [title = "", ...bodyLines] = draft.trim().split(/\r?\n/);
  return {
    title: title.trim(),
    body: bodyLines.join("\n").trim(),
  };
}

function uniqueIssueRefs(value: string): string[] {
  const refs = value.match(/(?:[A-Z][A-Z0-9]{0,19}-\d{1,10}|[a-zA-Z0-9_.-]{1,200}\/[a-zA-Z0-9_.-]{1,200}#\d{1,10}|#\d{1,10})/g) ?? [];
  return Array.from(new Set(refs));
}
