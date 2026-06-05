import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  BASELINE_HOOK_CAPABILITIES,
  planHookCapabilities,
  type HookCapability,
} from "../src/index.ts";

describe("hook capability planner", () => {
  it("runs all desired baseline capabilities with Commitly when no repo hooks are detected", () => {
    const plan = planHookCapabilities({
      desiredCapabilities: [...BASELINE_HOOK_CAPABILITIES],
      repoHooks: [],
    });

    assert.deepEqual(
      plan.items.map((item) => item.capability),
      [...BASELINE_HOOK_CAPABILITIES],
    );

    for (const capability of BASELINE_HOOK_CAPABILITIES as readonly HookCapability[]) {
      const item = plan.items.find((candidate) => candidate.capability === capability);

      assert.equal(item?.action, "run-with-commitly");
      assert.equal(item?.confidence, "high");
      assert.match(item?.reason ?? "", /no repo hooks/i);
    }
  });

  it("marks a desired capability as covered when a repo hook covers it with high confidence", () => {
    const plan = planHookCapabilities({
      desiredCapabilities: ["lint"],
      repoHooks: [
        {
          id: "husky-pre-commit",
          source: ".husky/pre-commit",
          capabilities: ["lint"],
          confidence: "high",
        },
      ],
    });

    assert.deepEqual(plan.items, [
      {
        capability: "lint",
        action: "covered-by-repo-hook",
        confidence: "high",
        reason: "Covered by repo hook .husky/pre-commit.",
      },
    ]);
  });

  it("runs missing desired capabilities when a known repo hook covers only some capabilities", () => {
    const plan = planHookCapabilities({
      desiredCapabilities: ["lint", "typecheck"],
      repoHooks: [
        {
          id: "lint-staged",
          source: "lint-staged",
          capabilities: ["lint"],
          confidence: "high",
        },
      ],
    });

    assert.deepEqual(plan.items, [
      {
        capability: "lint",
        action: "covered-by-repo-hook",
        confidence: "high",
        reason: "Covered by repo hook lint-staged.",
      },
      {
        capability: "typecheck",
        action: "run-with-commitly",
        confidence: "high",
        reason: "No repo hook covers typecheck, so Commitly will run it.",
      },
    ]);
  });

  it("keeps unknown repo hooks as git-only and still runs desired baseline capabilities", () => {
    const plan = planHookCapabilities({
      desiredCapabilities: ["conflicts"],
      repoHooks: [
        {
          id: "native-pre-commit",
          source: ".git/hooks/pre-commit",
        },
      ],
    });

    assert.deepEqual(plan.items, [
      {
        hookId: "native-pre-commit",
        source: ".git/hooks/pre-commit",
        action: "run-by-git-only",
        confidence: "low",
        reason: "Unknown repo hook .git/hooks/pre-commit will run later through git.",
      },
      {
        capability: "conflicts",
        action: "run-with-commitly",
        confidence: "high",
        reason: "No repo hook covers conflicts, so Commitly will run it.",
      },
    ]);
  });

  it("runs a baseline capability and reports overlap when repo hook coverage is low confidence", () => {
    const plan = planHookCapabilities({
      desiredCapabilities: ["secret-scan"],
      repoHooks: [
        {
          id: "native-pre-commit",
          source: ".git/hooks/pre-commit",
          capabilities: ["secret-scan"],
          confidence: "low",
        },
      ],
    });

    assert.deepEqual(plan.items, [
      {
        capability: "secret-scan",
        action: "run-with-commitly",
        confidence: "low",
        reason:
          "Repo hook .git/hooks/pre-commit may cover secret-scan, but confidence is low; Commitly will run it too.",
      },
    ]);
  });

  it("skips an optional expensive capability when disabled by config", () => {
    const plan = planHookCapabilities({
      desiredCapabilities: ["test", "lint"],
      disabledCapabilities: {
        test: "Full test suite is disabled for normal commits.",
      },
      repoHooks: [],
    });

    assert.deepEqual(plan.items, [
      {
        capability: "test",
        action: "skipped",
        confidence: "high",
        reason: "Full test suite is disabled for normal commits.",
      },
      {
        capability: "lint",
        action: "run-with-commitly",
        confidence: "high",
        reason: "No repo hooks detected, so Commitly will run this baseline capability.",
      },
    ]);
  });

  it("does not edit, delete, or replace opaque repo hooks", () => {
    const plan = planHookCapabilities({
      desiredCapabilities: ["conflicts"],
      repoHooks: [
        {
          id: "opaque",
          source: ".git/hooks/pre-commit",
        },
      ],
    });

    assert.equal(
      plan.items.some((item) =>
        ["edit-hook", "delete-hook", "replace-hook"].includes(item.action),
      ),
      false,
    );
    assert.equal(plan.items[0]?.action, "run-by-git-only");
  });
});
