import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createBranchFromDescription,
  type BranchGitAdapter,
  type LlmHarness,
} from "../src/index.ts";

describe("branch workflow", () => {
  it("uses Sonnet to generate a branch name and creates the branch", async () => {
    const requests: Array<{ model: string; prompt: string }> = [];
    const harness: LlmHarness = {
      async complete(request) {
        requests.push(request);
        return "feat/add-billing-page";
      },
    };
    const branches: string[] = [];
    const git: BranchGitAdapter = {
      async createAndSwitchBranch(name) {
        branches.push(name);
      },
    };

    const result = await createBranchFromDescription({
      description: "add billing page",
      harness,
      git,
    });

    assert.equal(result.branchName, "feat/add-billing-page");
    assert.deepEqual(branches, ["feat/add-billing-page"]);
    assert.equal(requests[0]?.model, "sonnet");
    assert.match(requests[0]?.prompt ?? "", /add billing page/);
  });
});
