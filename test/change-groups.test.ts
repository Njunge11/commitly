import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { groupFileSummaries, type FileSummary } from "../src/index.ts";

describe("change groups", () => {
  it("groups related file summaries into change groups", () => {
    const summaries: FileSummary[] = [
      {
        path: "src/billing/invoices.ts",
        status: "modified",
        category: "source",
        summary: "Adds invoice retry handling",
        important: true,
        patchCoverage: "full",
      },
      {
        path: "test/billing/invoices.test.ts",
        status: "modified",
        category: "test",
        summary: "Covers invoice retry handling",
        important: true,
        patchCoverage: "full",
      },
      {
        path: "docs/billing.md",
        status: "modified",
        category: "docs",
        summary: "Documents billing setup",
        important: true,
        patchCoverage: "full",
      },
    ];

    assert.deepEqual(groupFileSummaries(summaries), [
      {
        id: "billing",
        label: "billing",
        type: "feat",
        files: ["src/billing/invoices.ts", "test/billing/invoices.test.ts"],
        summary: "Adds invoice retry handling\nCovers invoice retry handling",
      },
      {
        id: "docs",
        label: "docs",
        type: "docs",
        files: ["docs/billing.md"],
        summary: "Documents billing setup",
      },
    ]);
  });
});
