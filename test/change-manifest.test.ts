import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildStagedChangeManifest } from "../src/index.ts";

describe("staged change manifest", () => {
  it("includes every staged file with status, stats, binary flag, and category", async () => {
    const manifest = await buildStagedChangeManifest({
      async getStagedNameStatus() {
        return [
          "A\tsrc/new.ts",
          "M\ttest/new.test.ts",
          "D\tdocs/old.md",
          "R100\tconfig/old.json\tconfig/new.json",
        ].join("\n");
      },
      async getStagedNumstat() {
        return [
          "12\t0\tsrc/new.ts",
          "3\t1\ttest/new.test.ts",
          "0\t8\tdocs/old.md",
          "2\t2\tconfig/old.json => config/new.json",
        ].join("\n");
      },
    });

    assert.deepEqual(manifest.files, [
      {
        path: "src/new.ts",
        status: "added",
        insertions: 12,
        deletions: 0,
        binary: false,
        category: "source",
      },
      {
        path: "test/new.test.ts",
        status: "modified",
        insertions: 3,
        deletions: 1,
        binary: false,
        category: "test",
      },
      {
        path: "docs/old.md",
        status: "deleted",
        insertions: 0,
        deletions: 8,
        binary: false,
        category: "docs",
      },
      {
        path: "config/new.json",
        status: "renamed",
        insertions: 2,
        deletions: 2,
        binary: false,
        category: "config",
      },
    ]);
  });
});
