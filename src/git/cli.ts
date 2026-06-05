import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import type { CommitStagingGit } from "../commit/staging.ts";
import type { StagedManifestGit } from "../commit/manifest.ts";
import type { GitCommitAdapter } from "../commit/hooks.ts";
import type { BranchGitAdapter } from "../branch/workflow.ts";
import type { PrGitAdapter } from "../pr/workflow.ts";

const execFileAsync = promisify(execFile);

export type GitCli = CommitStagingGit &
  StagedManifestGit &
  GitCommitAdapter &
  BranchGitAdapter &
  PrGitAdapter & {
    getPatch(path: string): Promise<string>;
  };

export function createGitCli(cwd: string): GitCli {
  return {
    async getStagedFiles() {
      const stdout = await runGit(cwd, ["diff", "--cached", "--name-only", "-z"]);
      return stdout.split("\0").filter(Boolean);
    },
    async stagePaths(paths: string[]) {
      await runGit(cwd, ["add", "--", ...paths]);
    },
    async stageAll() {
      await runGit(cwd, ["add", "-A"]);
    },
    async getStagedNameStatus() {
      return runGit(cwd, ["diff", "--cached", "--name-status"]);
    },
    async getStagedNumstat() {
      return runGit(cwd, ["diff", "--cached", "--numstat"]);
    },
    async getPatch(path: string) {
      return runGit(cwd, ["diff", "--cached", "--", path]);
    },
    async commit(message, options) {
      await runGit(cwd, [
        "commit",
        ...(options?.noVerify ? ["--no-verify"] : []),
        "-m",
        message,
      ]);
    },
    async createAndSwitchBranch(name) {
      await runGit(cwd, ["switch", "-c", name]);
    },
    async detectBaseBranch() {
      try {
        return (await runGit(cwd, ["symbolic-ref", "refs/remotes/origin/HEAD", "--short"]))
          .replace(/^origin\//, "")
          .trim();
      } catch {
        for (const candidate of ["main", "master"]) {
          try {
            await runGit(cwd, ["rev-parse", "--verify", candidate]);
            return candidate;
          } catch {
            // Try the next common base branch.
          }
        }
        return "main";
      }
    },
    async getCurrentBranch() {
      return (await runGit(cwd, ["branch", "--show-current"])).trim();
    },
    async getBranchDiff(baseBranch) {
      return runGit(cwd, ["diff", `${baseBranch}...HEAD`]);
    },
    async getBranchCommits(baseBranch) {
      const output = await runGit(cwd, ["log", "--format=%s", `${baseBranch}..HEAD`]);
      return output.split("\n").filter(Boolean);
    },
    async getPrTemplate() {
      for (const path of [
        join(cwd, ".github", "pull_request_template.md"),
        join(cwd, "PULL_REQUEST_TEMPLATE.md"),
      ]) {
        try {
          return await readFile(path, "utf8");
        } catch {
          // Try the next supported template location.
        }
      }
      return undefined;
    },
    async createPullRequest({ title, body, baseBranch }) {
      await runCommand(cwd, "gh", [
        "pr",
        "create",
        "--base",
        baseBranch,
        "--title",
        title,
        "--body",
        body,
      ]);
    },
  };
}

async function runGit(cwd: string, args: string[]): Promise<string> {
  return runCommand(cwd, "git", args);
}

async function runCommand(cwd: string, command: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync(command, args, {
    cwd,
    encoding: "utf8",
  });

  return stdout;
}
