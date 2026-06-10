import type { ChangeManifest } from "./manifest.ts";
import type { ChangeGroup } from "./groups.ts";
import type { FileSummary } from "./summaries.ts";
import type { CommitDraft } from "./coverage.ts";
import { validateCommitCoverage } from "./coverage.ts";

export type CommitMessageHarness = {
  generateCommitDraft(input: {
    manifest: ChangeManifest;
    summaries: FileSummary[];
    groups: ChangeGroup[];
    model: "haiku" | "sonnet";
    inferredType: ChangeGroup["type"];
    inferredScope?: string;
    issueRefs: string[];
  }): Promise<CommitDraft>;
};

export type CommitMessageGenerationInput = {
  manifest: ChangeManifest;
  summaries: FileSummary[];
  groups: ChangeGroup[];
  harness: CommitMessageHarness;
  issueRefs?: string[];
  edit?: boolean;
  editor?: {
    edit(initialValue: string): Promise<string>;
  };
  commitlint?: {
    validate(message: string): Promise<ConventionalCommitValidationResult>;
  };
};

export type CommitMessageGenerationResult = {
  draft: CommitDraft;
};

export type ConventionalCommitValidationResult =
  | { ok: true }
  | { ok: false; message: string };

export async function generateCommitMessage(
  input: CommitMessageGenerationInput,
): Promise<CommitMessageGenerationResult> {
  const inference = inferCommitShape(input.groups);
  const draft = await input.harness.generateCommitDraft({
    manifest: input.manifest,
    summaries: input.summaries,
    groups: input.groups,
    model: "haiku",
    inferredType: inference.type,
    inferredScope: inference.scope,
    issueRefs: input.issueRefs ?? [],
  });
  if (input.edit) {
    if (!input.editor) {
      throw new Error("An editor is required when edit mode is enabled.");
    }
    draft.message = await input.editor.edit(draft.message);
  }
  const conventionalCommit = validateConventionalCommit(draft.message);

  if (!conventionalCommit.ok) {
    throw new Error(conventionalCommit.message);
  }

  if (requiresBody(input.groups, input.summaries) && !hasBody(draft.message)) {
    throw new Error(
      "Commit message must include a body when important secondary change groups are present.",
    );
  }

  const inventedIssueRef = findInventedIssueRef(draft.message, input.issueRefs ?? []);
  if (inventedIssueRef) {
    throw new Error(`Commit message contains invented issue ref ${inventedIssueRef}.`);
  }

  if (hasBreakingChange(input.groups) && !hasBreakingMarker(draft.message)) {
    throw new Error(
      "Breaking change commit messages must include ! in the header or a BREAKING CHANGE: footer.",
    );
  }

  if (input.commitlint) {
    const commitlintResult = await input.commitlint.validate(draft.message);
    if (!commitlintResult.ok) {
      throw new Error(commitlintResult.message);
    }
  }

  const coverage = validateCommitCoverage({
    manifest: input.manifest,
    summaries: input.summaries,
    groups: input.groups,
    draft,
  });

  if (!coverage.ok) {
    throw new Error(coverage.message);
  }

  return {
    draft,
  };
}

export function validateConventionalCommit(
  message: string,
): ConventionalCommitValidationResult {
  const header = message.split(/\r?\n/, 1)[0] ?? "";
  const pattern =
    /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9-]+\))?!?: .+[^.]$/;

  if (!pattern.test(header)) {
    return {
      ok: false,
      message: "Commit message must start with a valid Conventional Commit header.",
    };
  }

  return { ok: true };
}

function inferCommitShape(groups: ChangeGroup[]): {
  type: ChangeGroup["type"];
  scope?: string;
} {
  const primaryGroup = groups[0];

  if (!primaryGroup) {
    return { type: "chore" };
  }

  return {
    type: primaryGroup.type,
    scope: primaryGroup.id === "docs" || primaryGroup.id === "dependencies" ? undefined : primaryGroup.id,
  };
}

function requiresBody(groups: ChangeGroup[], summaries: FileSummary[]): boolean {
  const importantFiles = new Set(
    summaries.filter((summary) => summary.important).map((summary) => summary.path),
  );
  const importantGroups = groups.filter((group) =>
    group.files.some((file) => importantFiles.has(file)),
  );

  return importantGroups.length > 1;
}

function hasBody(message: string): boolean {
  const lines = message.split(/\r?\n/);
  return lines.length > 2 && lines.slice(1).some((line) => line.trim().length > 0);
}

function extractJiraRefs(message: string): string[] {
  const results: string[] = [];
  let i = 0;
  while (i < message.length) {
    if (message[i]! < 'A' || message[i]! > 'Z') { i++; continue; }
    let j = i + 1;
    while (j < message.length && ((message[j]! >= 'A' && message[j]! <= 'Z') || (message[j]! >= '0' && message[j]! <= '9'))) j++;
    if (j === i + 1 || j >= message.length || message[j] !== '-') { i = j; continue; }
    let k = j + 1;
    while (k < message.length && message[k]! >= '0' && message[k]! <= '9') k++;
    if (k === j + 1) { i = k; continue; }
    results.push(message.slice(i, k));
    i = k;
  }
  return results;
}

function findInventedIssueRef(message: string, knownIssueRefs: string[]): string | undefined {
  const known = new Set(knownIssueRefs);
  const jiraRefs = extractJiraRefs(message);
  const fullGithubRefs = extractFullGithubRefs(message);
  const bareRefs = (message.match(/#\d+/g) ?? []).filter(
    (ref) => !fullGithubRefs.some((full) => full.endsWith(ref)),
  );
  const refs = [...jiraRefs, ...fullGithubRefs, ...bareRefs];

  return refs.find((ref) => !known.has(ref));
}

function isGithubRefChar(c: string): boolean {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
    (c >= '0' && c <= '9') || c === '_' || c === '.' || c === '-';
}

function scanRefCharsBackward(message: string, start: number, limit: number): number {
  let pos = start;
  while (pos >= limit && isGithubRefChar(message[pos]!)) pos--;
  return pos;
}

function tryParseGithubRef(message: string, hashPos: number, numEnd: number, lastMatchEnd: number): string | null {
  const k = scanRefCharsBackward(message, hashPos - 1, lastMatchEnd);
  const repoStart = k + 1;
  if (k < lastMatchEnd || message[k] !== '/' || repoStart === hashPos) return null;
  const l = scanRefCharsBackward(message, k - 1, lastMatchEnd);
  const ownerStart = l + 1;
  if (ownerStart === k) return null;
  return message.slice(ownerStart, numEnd);
}

function extractFullGithubRefs(message: string): string[] {
  const results: string[] = [];
  let i = 0;
  let lastMatchEnd = 0;
  while (i < message.length) {
    if (message[i] !== '#') { i++; continue; }
    let numEnd = i + 1;
    while (numEnd < message.length && message[numEnd]! >= '0' && message[numEnd]! <= '9') numEnd++;
    if (numEnd === i + 1) { i++; continue; }
    const ref = tryParseGithubRef(message, i, numEnd, lastMatchEnd);
    if (ref !== null) {
      results.push(ref);
      lastMatchEnd = numEnd;
    }
    i = numEnd;
  }
  return results;
}

function hasBreakingChange(groups: ChangeGroup[]): boolean {
  return groups.some((group) => /\bbreaking\b/i.test(group.risk ?? ""));
}

function hasBreakingMarker(message: string): boolean {
  const header = message.split(/\r?\n/, 1)[0] ?? "";
  return /^[a-z]+(?:\([a-z0-9-]+\))?!:/.test(header) || /^BREAKING CHANGE:/m.test(message);
}
