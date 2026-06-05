export type CommitStagingMode =
  | { kind: "staged" }
  | { kind: "add"; paths: string[] }
  | { kind: "add-all" };

export type CommitStagingGit = {
  getStagedFiles(): Promise<string[]>;
  stagePaths(paths: string[]): Promise<void>;
  stageAll(): Promise<void>;
};

export type CommitStagingResult = {
  mode: CommitStagingMode["kind"];
  stagedFiles: string[];
};

export async function applyCommitStagingMode(
  git: CommitStagingGit,
  mode: CommitStagingMode = { kind: "staged" },
): Promise<CommitStagingResult> {
  if (mode.kind === "add") {
    await git.stagePaths(mode.paths);
  }

  if (mode.kind === "add-all") {
    await git.stageAll();
  }

  const stagedFiles = await git.getStagedFiles();

  if (stagedFiles.length === 0) {
    throw new Error(
      "No staged files found. Stage files first, pass --add <path...>, or pass --add-all.",
    );
  }

  return {
    mode: mode.kind,
    stagedFiles,
  };
}
