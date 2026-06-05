import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  runCommitWithHooks,
  type CommitlyHook,
  type GitCommitAdapter,
} from "../src/index.ts";

describe("commitly hooks", () => {
  it("runs built-in hooks before git commit", async () => {
    const events: string[] = [];
    const hooks: CommitlyHook[] = [
      {
        id: "conflicts",
        stage: "pre-git-commit",
        async run() {
          events.push("hook:conflicts");
          return { status: "passed" };
        },
      },
    ];
    const git: GitCommitAdapter = {
      async commit() {
        events.push("git:commit");
      },
    };

    const result = await runCommitWithHooks({
      git,
      hooks,
      context: {
        message: "feat: add app",
        stagedFiles: ["src/app.ts"],
      },
    });

    assert.deepEqual(events, ["hook:conflicts", "git:commit"]);
    assert.deepEqual(result.hookResults, [{ status: "passed" }]);
  });

  it("aborts the commit and surfaces output when a hook fails", async () => {
    const events: string[] = [];
    const hooks: CommitlyHook[] = [
      {
        id: "secret-scan",
        stage: "pre-git-commit",
        async run() {
          events.push("hook:secret-scan");
          return {
            status: "failed",
            message: "Secret scan failed",
            output: "AWS_SECRET_ACCESS_KEY found in src/config.ts",
          };
        },
      },
    ];
    const git: GitCommitAdapter = {
      async commit() {
        events.push("git:commit");
      },
    };

    await assert.rejects(
      runCommitWithHooks({
        git,
        hooks,
        context: {
          message: "feat: add app",
          stagedFiles: ["src/config.ts"],
        },
      }),
      /AWS_SECRET_ACCESS_KEY/,
    );
    assert.deepEqual(events, ["hook:secret-scan"]);
  });

  it("refreshes staged context before committing when a hook changes files", async () => {
    const events: string[] = [];
    const hooks: CommitlyHook[] = [
      {
        id: "format",
        stage: "pre-git-commit",
        async run() {
          events.push("hook:format");
          return {
            status: "changed",
            message: "Formatted files",
            changedFiles: ["src/app.ts"],
          };
        },
      },
    ];
    const git: GitCommitAdapter = {
      async commit(_message, _options) {
        events.push("git:commit");
      },
    };
    let committedContext: string[] = [];

    await runCommitWithHooks({
      git: {
        async commit(message, options) {
          committedContext = options?.noVerify ? [] : ["message", message];
          await git.commit(message, options);
        },
      },
      hooks,
      context: {
        message: "feat: add app",
        stagedFiles: ["src/app.ts"],
      },
      async refreshContext() {
        events.push("refresh");
        return {
          message: "feat: add app",
          stagedFiles: ["src/app.ts", "src/app.css"],
        };
      },
    });

    assert.deepEqual(events, ["hook:format", "refresh", "git:commit"]);
    assert.deepEqual(committedContext, ["message", "feat: add app"]);
  });

  it("skips Commitly hooks only when requested", async () => {
    const events: string[] = [];
    const hooks: CommitlyHook[] = [
      {
        id: "conflicts",
        stage: "pre-git-commit",
        async run() {
          events.push("hook:conflicts");
          return { status: "passed" };
        },
      },
    ];
    const git: GitCommitAdapter = {
      async commit() {
        events.push("git:commit");
      },
    };

    await runCommitWithHooks({
      git,
      hooks,
      skipCommitlyHooks: true,
      context: {
        message: "feat: add app",
        stagedFiles: ["src/app.ts"],
      },
    });

    assert.deepEqual(events, ["git:commit"]);
  });

  it("passes noVerify to git commit only when git hooks are skipped", async () => {
    const events: string[] = [];
    const hooks: CommitlyHook[] = [
      {
        id: "conflicts",
        stage: "pre-git-commit",
        async run() {
          events.push("hook:conflicts");
          return { status: "passed" };
        },
      },
    ];
    const commitOptions: Array<{ noVerify?: boolean } | undefined> = [];
    const git: GitCommitAdapter = {
      async commit(_message, options) {
        events.push("git:commit");
        commitOptions.push(options);
      },
    };

    await runCommitWithHooks({
      git,
      hooks,
      skipGitHooks: true,
      context: {
        message: "feat: add app",
        stagedFiles: ["src/app.ts"],
      },
    });

    assert.deepEqual(events, ["hook:conflicts", "git:commit"]);
    assert.deepEqual(commitOptions, [{ noVerify: true }]);
  });

  it("dry-run reports planned actions without mutating git state", async () => {
    const events: string[] = [];
    const hooks: CommitlyHook[] = [
      {
        id: "conflicts",
        stage: "pre-git-commit",
        async run() {
          events.push("hook:conflicts");
          return { status: "passed" };
        },
      },
    ];
    const git: GitCommitAdapter = {
      async commit() {
        events.push("git:commit");
      },
    };

    const result = await runCommitWithHooks({
      git,
      hooks,
      dryRun: true,
      context: {
        message: "feat: add app",
        stagedFiles: ["src/app.ts"],
      },
    });

    assert.deepEqual(events, ["hook:conflicts"]);
    assert.deepEqual(result.plannedActions, ["git commit"]);
  });
});
