export {
  BASELINE_HOOK_CAPABILITIES,
  planHookCapabilities,
} from "./hooks/planner.ts";

export type {
  HookCapability,
  HookPlan,
  HookPlanItem,
  HookPlannerInput,
  RepoHookSignal,
} from "./hooks/planner.ts";

export { applyCommitStagingMode } from "./commit/staging.ts";

export type {
  CommitStagingGit,
  CommitStagingMode,
  CommitStagingResult,
} from "./commit/staging.ts";

export { createGitCli } from "./git/cli.ts";

export { buildStagedChangeManifest } from "./commit/manifest.ts";

export type {
  ChangeFile,
  ChangeFileCategory,
  ChangeFileStatus,
  ChangeManifest,
  StagedManifestGit,
} from "./commit/manifest.ts";

export { buildFileSummaries } from "./commit/summaries.ts";

export type { FileSummary, FileSummaryOptions } from "./commit/summaries.ts";

export { groupFileSummaries } from "./commit/groups.ts";

export type { ChangeGroup, ConventionalCommitType } from "./commit/groups.ts";

export { validateCommitCoverage } from "./commit/coverage.ts";

export type {
  CommitCoverageIssue,
  CommitCoverageResult,
  CommitDraft,
} from "./commit/coverage.ts";

export { generateCommitMessage, validateConventionalCommit } from "./commit/message.ts";

export type {
  CommitMessageGenerationInput,
  CommitMessageGenerationResult,
  CommitMessageHarness,
  ConventionalCommitValidationResult,
} from "./commit/message.ts";

export { runCommitWithHooks } from "./commit/hooks.ts";

export type {
  CommitlyHook,
  CommitlyHookContext,
  CommitlyHookResult,
  CommitlyHookStage,
  GitCommitAdapter,
} from "./commit/hooks.ts";

export { createClaudeCliHarness } from "./llm/claude.ts";

export type { LlmHarness, LlmModel, LlmRequest, LlmRunner } from "./llm/claude.ts";

export { createBranchFromDescription } from "./branch/workflow.ts";

export type { BranchGitAdapter, BranchWorkflowResult } from "./branch/workflow.ts";

export { draftPullRequest } from "./pr/workflow.ts";

export type { PrGitAdapter, PrWorkflowResult } from "./pr/workflow.ts";

export { getRendererOptions, selectRenderer } from "./ui/select-renderer.ts";

export type {
  RendererKind,
  RendererOptions,
  RendererSelectionInput,
} from "./ui/select-renderer.ts";
