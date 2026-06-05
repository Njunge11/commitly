import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { createGitCli } from "../src/index.ts";

const execFileAsync = promisify(execFile);

async function initRepo(): Promise<string> {
  const cwd = await mkdtemp(join(tmpdir(), "commitly-git-"));
  await execFileAsync("git", ["init"], { cwd });
  return cwd;
}

describe("git cli adapter", () => {
  it("does not include ignored files when staging all changes", async () => {
    const cwd = await initRepo();
    await writeFile(join(cwd, ".gitignore"), "*.log\n");
    await writeFile(join(cwd, "visible.txt"), "visible\n");
    await writeFile(join(cwd, "ignored.log"), "ignored\n");

    const git = createGitCli(cwd);

    await git.stageAll();

    assert.deepEqual((await git.getStagedFiles()).sort(), [
      ".gitignore",
      "visible.txt",
    ]);
  });
});
