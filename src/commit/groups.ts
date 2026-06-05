import type { FileSummary } from "./summaries.ts";

export type ConventionalCommitType =
  | "feat"
  | "fix"
  | "docs"
  | "style"
  | "refactor"
  | "perf"
  | "test"
  | "build"
  | "ci"
  | "chore"
  | "revert";

export type ChangeGroup = {
  id: string;
  label: string;
  type: ConventionalCommitType;
  files: string[];
  summary: string;
  risk?: string;
};

export function groupFileSummaries(summaries: FileSummary[]): ChangeGroup[] {
  const groups = new Map<string, FileSummary[]>();

  for (const summary of summaries) {
    const key = groupKey(summary);
    groups.set(key, [...(groups.get(key) ?? []), summary]);
  }

  return Array.from(groups, ([id, groupSummaries]) => ({
    id,
    label: id,
    type: inferType(groupSummaries),
    files: groupSummaries.map((summary) => summary.path),
    summary: groupSummaries.map((summary) => summary.summary).join("\n"),
  }));
}

function groupKey(summary: FileSummary): string {
  if (summary.category === "docs") {
    return "docs";
  }

  if (summary.category === "lockfile") {
    return "dependencies";
  }

  const parts = summary.path.split("/");
  const meaningfulParts = parts.filter(
    (part) => !["src", "app", "lib", "test", "tests", "__tests__"].includes(part),
  );

  return slug(meaningfulParts[0] ?? parts[0] ?? "change");
}

function inferType(summaries: FileSummary[]): ConventionalCommitType {
  if (summaries.every((summary) => summary.category === "docs")) {
    return "docs";
  }

  if (summaries.every((summary) => summary.category === "test")) {
    return "test";
  }

  if (summaries.every((summary) => summary.category === "config")) {
    return "chore";
  }

  return "feat";
}

function slug(value: string): string {
  return value
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}
