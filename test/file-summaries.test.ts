import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildFileSummaries, type ChangeManifest } from "../src/index.ts";

describe("file summaries", () => {
  it("represents generated, lockfile, binary asset, and snapshot files without patch content", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/api.generated.ts",
          status: "modified",
          insertions: 30,
          deletions: 8,
          binary: false,
          category: "generated",
        },
        {
          path: "pnpm-lock.yaml",
          status: "modified",
          insertions: 4,
          deletions: 4,
          binary: false,
          category: "lockfile",
        },
        {
          path: "public/logo.png",
          status: "added",
          insertions: null,
          deletions: null,
          binary: true,
          category: "asset",
        },
        {
          path: "src/__snapshots__/view.test.ts.snap",
          status: "modified",
          insertions: 12,
          deletions: 3,
          binary: false,
          category: "snapshot",
        },
      ],
    };

    const summaries = await buildFileSummaries(manifest);

    assert.deepEqual(
      summaries.map(({ path, category, patchCoverage, important }) => ({
        path,
        category,
        patchCoverage,
        important,
      })),
      [
        {
          path: "src/api.generated.ts",
          category: "generated",
          patchCoverage: "metadata-only",
          important: false,
        },
        {
          path: "pnpm-lock.yaml",
          category: "lockfile",
          patchCoverage: "metadata-only",
          important: false,
        },
        {
          path: "public/logo.png",
          category: "asset",
          patchCoverage: "metadata-only",
          important: false,
        },
        {
          path: "src/__snapshots__/view.test.ts.snap",
          category: "snapshot",
          patchCoverage: "metadata-only",
          important: false,
        },
      ],
    );
  });

  it("merges large patch chunks into one file summary", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/large.ts",
          status: "modified",
          insertions: 100,
          deletions: 20,
          binary: false,
          category: "source",
        },
      ],
    };
    const summarizedChunks: string[] = [];

    const summaries = await buildFileSummaries(manifest, {
      maxPatchChars: 10,
      async getPatch() {
        return "0123456789abcdefghij";
      },
      async summarizePatch({ patch, chunkIndex, chunkCount }) {
        const summary = `chunk ${chunkIndex + 1} of ${chunkCount}: ${patch}`;
        summarizedChunks.push(summary);
        return summary;
      },
    });

    assert.deepEqual(summarizedChunks, [
      "chunk 1 of 2: 0123456789",
      "chunk 2 of 2: abcdefghij",
    ]);
    assert.deepEqual(summaries, [
      {
        path: "src/large.ts",
        status: "modified",
        category: "source",
        summary: "chunk 1 of 2: 0123456789\nchunk 2 of 2: abcdefghij",
        important: true,
        patchCoverage: "full",
      },
    ]);
  });

  it("includes every important staged file in file summaries", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/app.ts",
          status: "modified",
          insertions: 7,
          deletions: 1,
          binary: false,
          category: "source",
        },
        {
          path: "test/app.test.ts",
          status: "added",
          insertions: 20,
          deletions: 0,
          binary: false,
          category: "test",
        },
        {
          path: "src/app.generated.ts",
          status: "modified",
          insertions: 100,
          deletions: 90,
          binary: false,
          category: "generated",
        },
      ],
    };

    const summaries = await buildFileSummaries(manifest);

    assert.deepEqual(
      summaries.filter((summary) => summary.important).map((summary) => summary.path),
      ["src/app.ts", "test/app.test.ts"],
    );
  });
});
