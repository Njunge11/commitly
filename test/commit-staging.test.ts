import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { applyCommitStagingMode, type CommitStagingGit } from "../src/index.ts";

function createFakeGit(stagedFiles: string[]): CommitStagingGit & { calls: string[] } {
  const calls: string[] = [];

  return {
    calls,
    async getStagedFiles() {
      calls.push("getStagedFiles");
      return stagedFiles;
    },
    async stagePaths(paths: string[]) {
      calls.push(`stagePaths:${paths.join(",")}`);
    },
    async stageAll() {
      calls.push("stageAll");
    },
  };
}

describe("commit staging modes", () => {
  it("uses only currently staged files for the default commit mode", async () => {
    const git = createFakeGit(["src/index.ts", "README.md"]);

    const result = await applyCommitStagingMode(git, { kind: "staged" });

    assert.deepEqual(result, {
      mode: "staged",
      stagedFiles: ["src/index.ts", "README.md"],
    });
    assert.deepEqual(git.calls, ["getStagedFiles"]);
  });

  it("stages only provided paths before reading staged files for add mode", async () => {
    const git = createFakeGit(["src/feature.ts"]);

    const result = await applyCommitStagingMode(git, {
      kind: "add",
      paths: ["src/feature.ts", "test/feature.test.ts"],
    });

    assert.deepEqual(result, {
      mode: "add",
      stagedFiles: ["src/feature.ts"],
    });
    assert.deepEqual(git.calls, [
      "stagePaths:src/feature.ts,test/feature.test.ts",
      "getStagedFiles",
    ]);
  });

  it("stages all non-ignored changes before reading staged files for add-all mode", async () => {
    const git = createFakeGit(["src/new.ts", "src/changed.ts", "old.ts"]);

    const result = await applyCommitStagingMode(git, { kind: "add-all" });

    assert.deepEqual(result, {
      mode: "add-all",
      stagedFiles: ["src/new.ts", "src/changed.ts", "old.ts"],
    });
    assert.deepEqual(git.calls, ["stageAll", "getStagedFiles"]);
  });

  it("fails when the staged set is empty after applying the staging mode", async () => {
    const git = createFakeGit([]);

    await assert.rejects(
      applyCommitStagingMode(git, { kind: "staged" }),
      /No staged files found/i,
    );

    assert.deepEqual(git.calls, ["getStagedFiles"]);
  });

  it("aborts before reading staged files when staging fails", async () => {
    const calls: string[] = [];
    const git: CommitStagingGit = {
      async getStagedFiles() {
        calls.push("getStagedFiles");
        return ["src/index.ts"];
      },
      async stagePaths() {
        calls.push("stagePaths");
        throw new Error("git add failed");
      },
      async stageAll() {
        calls.push("stageAll");
      },
    };

    await assert.rejects(
      applyCommitStagingMode(git, { kind: "add", paths: ["src/index.ts"] }),
      /git add failed/,
    );
    assert.deepEqual(calls, ["stagePaths"]);
  });
});
