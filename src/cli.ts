#!/usr/bin/env node
import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import {
  BASELINE_HOOK_CAPABILITIES,
  applyCommitStagingMode,
  buildFileSummaries,
  buildStagedChangeManifest,
  createBranchFromDescription,
  createClaudeCliHarness,
  createGitCli,
  draftPullRequest,
  generateCommitMessage,
  getRendererOptions,
  groupFileSummaries,
  planHookCapabilities,
  runCommitWithHooks,
  type CommitMessageHarness,
  type CommitStagingMode,
  type LlmRunner,
} from "./index.ts";

const execFileAsync = promisify(execFile);

async function main(argv = process.argv.slice(2)): Promise<void> {
  const command = argv[0];
  const args = argv.slice(1);
  const cwd = process.cwd();
  const git = createGitCli(cwd);
  const llm = createClaudeCliHarness(createNodeRunner(cwd));

  try {
    switch (command) {
      case "branch":
        await runBranch(args, git, llm);
        return;
      case "commit":
        await runCommit(args, git, llm);
        return;
      case "pr":
        await runPr(args, git, llm);
        return;
      case "status":
        await runStatus(args, git);
        return;
      default:
        printUsage();
        process.exitCode = command ? 1 : 0;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

function createNodeRunner(cwd: string): LlmRunner {
  return {
    async run(command, args, options) {
      return new Promise((resolve, reject) => {
        const child = spawn(command, args, {
          cwd,
          stdio: ["pipe", "pipe", "pipe"],
        });
        const stdout: Buffer[] = [];
        const stderr: Buffer[] = [];

        child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
        child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
        child.on("error", reject);
        child.on("close", (code) => {
          if (code === 0) {
            resolve({ stdout: Buffer.concat(stdout).toString("utf8") });
            return;
          }

          reject(
            new Error(
              Buffer.concat(stderr).toString("utf8").trim() ||
                `${command} exited with code ${code}`,
            ),
          );
        });
        child.stdin.end(options.stdin);
      });
    },
  };
}

async function runBranch(args: string[], git: ReturnType<typeof createGitCli>, llm: ReturnType<typeof createClaudeCliHarness>) {
  const type = valueAfter(args, "--type");
  const description = args
    .filter((arg, index) => !arg.startsWith("--") && args[index - 1] !== "--type")
    .join(" ")
    .trim();
  if (!description) {
    throw new Error('Usage: commitly branch "<description>"');
  }
  const result = await createBranchFromDescription({ description, git, harness: llm, type });
  console.log(result.branchName);
}

async function runCommit(args: string[], git: ReturnType<typeof createGitCli>, llm: ReturnType<typeof createClaudeCliHarness>) {
  const mode = parseCommitStagingMode(args);
  const dryRun = args.includes("--dry-run");
  const edit = args.includes("--edit");
  const skipCommitlyHooks = args.includes("--skip-commitly-hooks");
  const skipGitHooks = args.includes("--skip-git-hooks");
  const staging = await applyCommitStagingMode(git, mode);
  const manifest = await buildStagedChangeManifest(git);
  const summaries = await buildFileSummaries(manifest, {
    async getPatch(file) {
      return git.getPatch(file.path);
    },
    async summarizePatch({ file }) {
      return `${file.status} ${file.path}`;
    },
  });
  const groups = groupFileSummaries(summaries);
  const harness: CommitMessageHarness = {
    async generateCommitDraft({ inferredType, inferredScope }) {
      const message = await llm.complete({
        model: "haiku",
        prompt: [
          "Draft a Conventional Commit message from this structured staged-change context.",
          `Suggested type: ${inferredType}`,
          `Suggested scope: ${inferredScope ?? "none"}`,
          "Return only the commit message.",
          JSON.stringify({ manifest, summaries, groups }),
        ].join("\n"),
      });
      return {
        message,
        coveredFiles: summaries.filter((summary) => summary.important).map((summary) => summary.path),
        coveredGroups: groups.map((group) => group.id),
      };
    },
  };
  const generated = await generateCommitMessage({
    manifest,
    summaries,
    groups,
    harness,
    edit,
    editor: edit ? { edit: editText } : undefined,
  });

  const hookResult = await runCommitWithHooks({
    git,
    hooks: [],
    context: {
      message: generated.draft.message,
      stagedFiles: staging.stagedFiles,
    },
    dryRun,
    skipCommitlyHooks,
    skipGitHooks,
  });

  console.log(generated.draft.message);
  if (dryRun) {
    console.log(`Planned actions: ${hookResult.plannedActions.join(", ")}`);
  }
}

function parseCommitStagingMode(args: string[]): CommitStagingMode {
  if (args.includes("--add-all")) {
    return { kind: "add-all" };
  }
  const addIndex = args.indexOf("--add");
  if (addIndex >= 0) {
    const paths = args.slice(addIndex + 1).filter((arg) => !arg.startsWith("--"));
    if (paths.length === 0) {
      throw new Error("commitly commit --add requires at least one path.");
    }
    return { kind: "add", paths };
  }
  return { kind: "staged" };
}

async function runPr(args: string[], git: ReturnType<typeof createGitCli>, llm: ReturnType<typeof createClaudeCliHarness>) {
  const dryRun = args.includes("--dry-run");
  const base = valueAfter(args, "--base");
  const closes = valuesAfter(args, "--closes");
  const result = await draftPullRequest({
    git,
    harness: llm,
    baseBranch: base,
    closes,
    dryRun,
  });

  console.log(result.title);
  console.log("");
  console.log(result.body);
}

async function runStatus(args: string[], git: ReturnType<typeof createGitCli>) {
  if (!git.getCurrentBranch) {
    throw new Error("Git adapter cannot read the current branch.");
  }
  const renderer = getRendererOptions({
    stdoutIsTty: Boolean(process.stdout.isTTY),
    env: process.env,
    json: args.includes("--json"),
  });
  const branch = await git.getCurrentBranch();
  const stagedFiles = await git.getStagedFiles();
  const hookPlan = planHookCapabilities({
    desiredCapabilities: [...BASELINE_HOOK_CAPABILITIES],
    repoHooks: [],
  });
  const status = {
    branch,
    stagedFiles,
    hookPlan,
    models: {
      commit: "haiku",
      branch: "sonnet",
      pr: "sonnet",
    },
  };

  if (renderer.kind === "json") {
    console.log(JSON.stringify(status, null, 2));
    return;
  }

  console.log(`Branch: ${branch || "unknown"}`);
  console.log(`Staged files: ${stagedFiles.length}`);
  console.log("Commit model: haiku");
  console.log("PR model: sonnet");
  console.log(`Hook plan: ${hookPlan.items.length} items`);
}

async function editText(initialValue: string): Promise<string> {
  const editor = process.env.VISUAL ?? process.env.EDITOR;
  if (!editor) {
    throw new Error("Set EDITOR or VISUAL to use --edit.");
  }
  const directory = await mkdtemp(join(tmpdir(), "commitly-edit-"));
  const path = join(directory, "message.txt");
  await writeFile(path, initialValue, "utf8");
  await execFileAsync(editor, [path]);
  const edited = await readFile(path, "utf8");
  await unlink(path);
  return edited.trim();
}

function valueAfter(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function valuesAfter(args: string[], flag: string): string[] {
  const values: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === flag && args[index + 1]) {
      values.push(args[index + 1]);
      index += 1;
    }
  }
  return values;
}

function printUsage() {
  console.log([
    "Usage:",
    '  commitly branch "<description>"',
    "  commitly commit [--add <path...> | --add-all] [--dry-run] [--edit]",
    "  commitly pr [--dry-run] [--base <branch>] [--closes <ref>]",
    "  commitly status [--json]",
  ].join("\n"));
}

await main();
