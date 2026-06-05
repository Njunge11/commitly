export type CommitlyHookResult =
  | { status: "passed"; message?: string }
  | { status: "failed"; message: string; output?: string }
  | { status: "skipped"; reason: string }
  | { status: "changed"; message: string; changedFiles: string[] };

export type CommitlyHookStage = "pre-context" | "post-message" | "pre-git-commit";

export type CommitlyHookContext = {
  message: string;
  stagedFiles: string[];
};

export type CommitlyHook = {
  id: string;
  stage: CommitlyHookStage;
  run(context: CommitlyHookContext): Promise<CommitlyHookResult>;
};

export type GitCommitAdapter = {
  commit(message: string, options?: { noVerify?: boolean }): Promise<void>;
};

export async function runCommitWithHooks(input: {
  git: GitCommitAdapter;
  hooks: CommitlyHook[];
  context: CommitlyHookContext;
  refreshContext?(): Promise<CommitlyHookContext>;
  dryRun?: boolean;
  skipCommitlyHooks?: boolean;
  skipGitHooks?: boolean;
}): Promise<{ hookResults: CommitlyHookResult[]; plannedActions: string[] }> {
  const hookResults: CommitlyHookResult[] = [];
  let context = input.context;
  const plannedActions: string[] = [];

  if (!input.skipCommitlyHooks) {
    for (const hook of input.hooks) {
      const result = await hook.run(context);
      hookResults.push(result);

      if (result.status === "failed") {
        throw new Error(
          result.output ? `${result.message}\n${result.output}` : result.message,
        );
      }

      if (result.status === "changed" && input.refreshContext) {
        context = await input.refreshContext();
      }
    }
  }

  plannedActions.push("git commit");

  if (!input.dryRun) {
    await input.git.commit(context.message, { noVerify: input.skipGitHooks });
  }

  return { hookResults, plannedActions };
}
