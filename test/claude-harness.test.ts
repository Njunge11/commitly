import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createClaudeCliHarness, type LlmRunner } from "../src/index.ts";

describe("claude cli harness", () => {
  it("invokes claude -p with the configured model and prompt on stdin", async () => {
    const calls: Array<{
      command: string;
      args: string[];
      stdin: string;
    }> = [];
    const runner: LlmRunner = {
      async run(command, args, options) {
        calls.push({ command, args, stdin: options.stdin });
        return { stdout: "feat: add app\n" };
      },
    };
    const harness = createClaudeCliHarness(runner);

    const output = await harness.complete({
      model: "haiku",
      prompt: "Draft a commit message from this structured context.",
    });

    assert.equal(output, "feat: add app");
    assert.deepEqual(calls, [
      {
        command: "claude",
        args: ["-p", "--model", "haiku"],
        stdin: "Draft a commit message from this structured context.",
      },
    ]);
  });

  it("aborts with an actionable error when claude fails", async () => {
    const runner: LlmRunner = {
      async run() {
        throw new Error("exit 1");
      },
    };
    const harness = createClaudeCliHarness(runner);

    await assert.rejects(
      harness.complete({ model: "sonnet", prompt: "Draft a branch name." }),
      /Claude CLI failed: exit 1/,
    );
  });
});
