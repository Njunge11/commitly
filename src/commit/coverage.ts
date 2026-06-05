import type { ChangeManifest } from "./manifest.ts";
import type { ChangeGroup } from "./groups.ts";
import type { FileSummary } from "./summaries.ts";

export type CommitDraft = {
  message: string;
  coveredFiles: string[];
  coveredGroups: string[];
};

export type CommitCoverageIssue =
  | { kind: "missing-file"; path: string }
  | { kind: "missing-group"; id: string };

export type CommitCoverageResult =
  | { ok: true }
  | { ok: false; issues: CommitCoverageIssue[]; message: string };

export function validateCommitCoverage(input: {
  manifest: ChangeManifest;
  summaries: FileSummary[];
  groups: ChangeGroup[];
  draft: CommitDraft;
}): CommitCoverageResult {
  const coveredFiles = new Set(input.draft.coveredFiles);
  const coveredGroups = new Set(input.draft.coveredGroups);
  const coveredFilesFromGroups = new Set(
    input.groups
      .filter((group) => coveredGroups.has(group.id))
      .flatMap((group) => group.files),
  );
  const importantFiles = new Set(
    input.summaries.filter((summary) => summary.important).map((summary) => summary.path),
  );
  const issues: CommitCoverageIssue[] = [];

  for (const file of input.manifest.files) {
    if (
      importantFiles.has(file.path) &&
      !coveredFiles.has(file.path) &&
      !coveredFilesFromGroups.has(file.path)
    ) {
      issues.push({ kind: "missing-file", path: file.path });
    }
  }

  for (const group of input.groups) {
    const importantGroup = group.files.some((file) => importantFiles.has(file));
    if (importantGroup && !coveredGroups.has(group.id)) {
      issues.push({ kind: "missing-group", id: group.id });
    }
  }

  if (issues.length === 0) {
    return { ok: true };
  }

  return {
    ok: false,
    issues,
    message: `Commit draft does not cover important staged changes: ${formatIssues(issues)}.`,
  };
}

function formatIssues(issues: CommitCoverageIssue[]): string {
  return issues
    .map((issue) =>
      issue.kind === "missing-file" ? `file ${issue.path}` : `group ${issue.id}`,
    )
    .join("; ");
}
