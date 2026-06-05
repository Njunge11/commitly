import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { draftPullRequest, type LlmHarness, type PrGitAdapter } from "../src/index.ts";

describe("pr workflow", () => {
  it("detects the base branch and drafts with Sonnet", async () => {
    const calls: string[] = [];
    const git: PrGitAdapter = {
      async detectBaseBranch() {
        calls.push("detectBaseBranch");
        return "main";
      },
      async getBranchDiff(baseBranch) {
        calls.push(`getBranchDiff:${baseBranch}`);
        return "diff --git a/src/app.ts b/src/app.ts";
      },
      async getBranchCommits(baseBranch) {
        calls.push(`getBranchCommits:${baseBranch}`);
        return ["feat(app): add dashboard"];
      },
    };
    const harnessRequests: Array<{ model: string; prompt: string }> = [];
    const harness: LlmHarness = {
      async complete(request) {
        harnessRequests.push(request);
        return "feat(app): add dashboard\n\nAdds a dashboard view.";
      },
    };

    const result = await draftPullRequest({ git, harness });

    assert.deepEqual(calls, [
      "detectBaseBranch",
      "getBranchDiff:main",
      "getBranchCommits:main",
    ]);
    assert.equal(harnessRequests[0]?.model, "sonnet");
    assert.equal(result.baseBranch, "main");
    assert.equal(result.title, "feat(app): add dashboard");
    assert.equal(result.body, "Adds a dashboard view.");
  });

  it("carries non-closing issue refs from branch names and commits", async () => {
    const git: PrGitAdapter = {
      async detectBaseBranch() {
        return "main";
      },
      async getCurrentBranch() {
        return "feat/AUTH-123-login";
      },
      async getBranchDiff() {
        return "diff";
      },
      async getBranchCommits() {
        return ["fix(auth): refresh tokens (#42)"];
      },
    };
    const prompts: string[] = [];
    const harness: LlmHarness = {
      async complete(request) {
        prompts.push(request.prompt);
        return "fix(auth): refresh tokens\n\nRefs AUTH-123, #42";
      },
    };

    const result = await draftPullRequest({ git, harness });

    assert.deepEqual(result.issueRefs, ["AUTH-123", "#42"]);
    assert.match(prompts[0] ?? "", /Non-closing issue refs:\nAUTH-123\n#42/);
  });

  it("uses explicit closes refs only for closing references", async () => {
    const git: PrGitAdapter = {
      async detectBaseBranch() {
        return "main";
      },
      async getCurrentBranch() {
        return "feat/AUTH-123-login";
      },
      async getBranchDiff() {
        return "diff";
      },
      async getBranchCommits() {
        return ["feat(auth): add login"];
      },
    };
    const prompts: string[] = [];
    const harness: LlmHarness = {
      async complete(request) {
        prompts.push(request.prompt);
        return "feat(auth): add login\n\nCloses #99";
      },
    };

    const result = await draftPullRequest({ git, harness, closes: ["#99"] });

    assert.deepEqual(result.issueRefs, ["AUTH-123"]);
    assert.deepEqual(result.closingRefs, ["#99"]);
    assert.match(prompts[0] ?? "", /Non-closing issue refs:\nAUTH-123/);
    assert.match(prompts[0] ?? "", /Closing issue refs:\n#99/);
  });

  it("prefers the repo PR template when present", async () => {
    const git: PrGitAdapter = {
      async detectBaseBranch() {
        return "main";
      },
      async getBranchDiff() {
        return "diff";
      },
      async getBranchCommits() {
        return ["feat: add app"];
      },
      async getPrTemplate() {
        return "## Summary\n\n## Test Plan";
      },
    };
    const prompts: string[] = [];
    const harness: LlmHarness = {
      async complete(request) {
        prompts.push(request.prompt);
        return "feat: add app\n\n## Summary\nAdds app.\n\n## Test Plan\n- npm test";
      },
    };

    await draftPullRequest({ git, harness });

    assert.match(prompts[0] ?? "", /PR template:\n## Summary\n\n## Test Plan/);
  });

  it("dry-run returns title and body without creating a pull request", async () => {
    const created: string[] = [];
    const git: PrGitAdapter = {
      async detectBaseBranch() {
        return "main";
      },
      async getBranchDiff() {
        return "diff";
      },
      async getBranchCommits() {
        return ["feat: add app"];
      },
      async createPullRequest({ title }) {
        created.push(title);
      },
    };
    const harness: LlmHarness = {
      async complete() {
        return "feat: add app\n\nAdds app.";
      },
    };

    const result = await draftPullRequest({ git, harness, dryRun: true });

    assert.equal(result.title, "feat: add app");
    assert.equal(result.body, "Adds app.");
    assert.equal(result.dryRun, true);
    assert.deepEqual(created, []);
  });
});
