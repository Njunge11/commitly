export type HookCapability =
  | "format"
  | "lint"
  | "typecheck"
  | "test"
  | "commitlint"
  | "secret-scan"
  | "conflicts"
  | "change-coverage"
  | "conventional-commit";

export type HookPlanAction =
  | "run-with-commitly"
  | "covered-by-repo-hook"
  | "run-by-git-only"
  | "skipped";

export type HookPlanConfidence = "high" | "medium" | "low";

export type RepoHookSignal = {
  id: string;
  source: string;
  capabilities?: HookCapability[];
  confidence?: HookPlanConfidence;
};

export type CapabilityHookPlanItem = {
  capability: HookCapability;
  action: Exclude<HookPlanAction, "run-by-git-only">;
  confidence: HookPlanConfidence;
  reason: string;
};

export type GitOnlyHookPlanItem = {
  hookId: string;
  source: string;
  action: "run-by-git-only";
  confidence: HookPlanConfidence;
  reason: string;
};

export type HookPlanItem = CapabilityHookPlanItem | GitOnlyHookPlanItem;

export type HookPlan = {
  items: HookPlanItem[];
};

export type HookPlannerInput = {
  desiredCapabilities?: HookCapability[];
  disabledCapabilities?: Partial<Record<HookCapability, string>>;
  repoHooks?: RepoHookSignal[];
};

export const BASELINE_HOOK_CAPABILITIES: readonly HookCapability[] = [
  "conflicts",
  "secret-scan",
  "change-coverage",
  "conventional-commit",
];

export function planHookCapabilities(input: HookPlannerInput = {}): HookPlan {
  const desiredCapabilities = input.desiredCapabilities ?? BASELINE_HOOK_CAPABILITIES;
  const repoHooks = input.repoHooks ?? [];
  const unknownRepoHookItems: HookPlanItem[] = repoHooks
    .filter((repoHook) => !repoHook.capabilities || repoHook.capabilities.length === 0)
    .map((repoHook) => ({
      hookId: repoHook.id,
      source: repoHook.source,
      action: "run-by-git-only",
      confidence: "low",
      reason: `Unknown repo hook ${repoHook.source} will run later through git.`,
    }));

  return {
    items: [
      ...unknownRepoHookItems,
      ...desiredCapabilities.map((capability): CapabilityHookPlanItem => {
      const disabledReason = input.disabledCapabilities?.[capability];

      if (disabledReason) {
        return {
          capability,
          action: "skipped",
          confidence: "high",
          reason: disabledReason,
        };
      }

      const coveringHook = repoHooks.find(
        (repoHook) =>
          repoHook.confidence === "high" && repoHook.capabilities?.includes(capability),
      );

      if (coveringHook) {
        return {
          capability,
          action: "covered-by-repo-hook",
          confidence: "high",
          reason: `Covered by repo hook ${coveringHook.source}.`,
        };
      }

      const uncertainHook = repoHooks.find((repoHook) =>
        repoHook.capabilities?.includes(capability),
      );

      if (uncertainHook) {
        return {
          capability,
          action: "run-with-commitly",
          confidence: uncertainHook.confidence ?? "low",
          reason: `Repo hook ${uncertainHook.source} may cover ${capability}, but confidence is ${uncertainHook.confidence ?? "low"}; Commitly will run it too.`,
        };
      }

      return {
        capability,
        action: "run-with-commitly",
        confidence: "high",
        reason:
          repoHooks.length === 0
            ? "No repo hooks detected, so Commitly will run this baseline capability."
            : `No repo hook covers ${capability}, so Commitly will run it.`,
      };
      }),
    ],
  };
}
