import type { LlmHarness } from "../llm/claude.ts";

export type BranchGitAdapter = {
  createAndSwitchBranch(name: string): Promise<void>;
};

export type BranchWorkflowResult = {
  branchName: string;
};

export async function createBranchFromDescription(input: {
  description: string;
  harness: LlmHarness;
  git: BranchGitAdapter;
  type?: string;
}): Promise<BranchWorkflowResult> {
  const branchName = normalizeBranchName(
    await input.harness.complete({
      model: "sonnet",
      prompt: [
        `Create a git branch name for this description: ${input.description}`,
        `Required type: ${input.type ?? "infer"}`,
        "Return only <type>/<kebab-case-slug>.",
      ].join("\n"),
    }),
  );

  await input.git.createAndSwitchBranch(branchName);

  return { branchName };
}

function normalizeBranchName(value: string): string {
  return value.trim().replace(/^`|`$/g, "");
}
