import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  validateCommitCoverage,
  type ChangeGroup,
  type ChangeManifest,
  type FileSummary,
} from "../src/index.ts";

describe("commit coverage validation", () => {
  it("fails clearly when important files and groups are not covered", () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/billing.ts",
          status: "modified",
          insertions: 10,
          deletions: 1,
          binary: false,
          category: "source",
        },
      ],
    };
    const summaries: FileSummary[] = [
      {
        path: "src/billing.ts",
        status: "modified",
        category: "source",
        summary: "Adds billing retry behavior",
        important: true,
        patchCoverage: "full",
      },
    ];
    const groups: ChangeGroup[] = [
      {
        id: "billing",
        label: "billing",
        type: "feat",
        files: ["src/billing.ts"],
        summary: "Adds billing retry behavior",
      },
    ];

    assert.deepEqual(
      validateCommitCoverage({
        manifest,
        summaries,
        groups,
        draft: {
          message: "feat: update dashboard",
          coveredFiles: [],
          coveredGroups: [],
        },
      }),
      {
        ok: false,
        issues: [
          { kind: "missing-file", path: "src/billing.ts" },
          { kind: "missing-group", id: "billing" },
        ],
        message:
          "Commit draft does not cover important staged changes: file src/billing.ts; group billing.",
      },
    );
  });
});
