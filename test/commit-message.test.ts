import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  generateCommitMessage,
  type ChangeGroup,
  type ChangeManifest,
  type CommitMessageHarness,
  type FileSummary,
} from "../src/index.ts";

describe("commit message generation", () => {
  it("generates a valid Conventional Commit for a single clear change", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/billing/invoices.ts",
          status: "modified",
          insertions: 12,
          deletions: 2,
          binary: false,
          category: "source",
        },
      ],
    };
    const summaries: FileSummary[] = [
      {
        path: "src/billing/invoices.ts",
        status: "modified",
        category: "source",
        summary: "Adds invoice retry handling",
        important: true,
        patchCoverage: "full",
      },
    ];
    const groups: ChangeGroup[] = [
      {
        id: "billing",
        label: "billing",
        type: "feat",
        files: ["src/billing/invoices.ts"],
        summary: "Adds invoice retry handling",
      },
    ];
    const harness: CommitMessageHarness = {
      async generateCommitDraft({ model }) {
        assert.equal(model, "haiku");
        return {
          message: "feat(billing): add invoice retry handling",
          coveredFiles: ["src/billing/invoices.ts"],
          coveredGroups: ["billing"],
        };
      },
    };

    assert.deepEqual(
      await generateCommitMessage({ manifest, summaries, groups, harness }),
      {
        draft: {
          message: "feat(billing): add invoice retry handling",
          coveredFiles: ["src/billing/invoices.ts"],
          coveredGroups: ["billing"],
        },
      },
    );
  });

  it("infers type and optional scope from change groups for the draft harness", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/auth/login.ts",
          status: "modified",
          insertions: 8,
          deletions: 2,
          binary: false,
          category: "source",
        },
      ],
    };
    const summaries: FileSummary[] = [
      {
        path: "src/auth/login.ts",
        status: "modified",
        category: "source",
        summary: "Fixes login redirect handling",
        important: true,
        patchCoverage: "full",
      },
    ];
    const groups: ChangeGroup[] = [
      {
        id: "auth",
        label: "auth",
        type: "fix",
        files: ["src/auth/login.ts"],
        summary: "Fixes login redirect handling",
      },
    ];
    const harness: CommitMessageHarness = {
      async generateCommitDraft({ inferredType, inferredScope }) {
        assert.equal(inferredType, "fix");
        assert.equal(inferredScope, "auth");
        return {
          message: "fix(auth): handle login redirects",
          coveredFiles: ["src/auth/login.ts"],
          coveredGroups: ["auth"],
        };
      },
    };

    const result = await generateCommitMessage({ manifest, summaries, groups, harness });

    assert.equal(result.draft.message, "fix(auth): handle login redirects");
  });

  it("requires a body when the change has important secondary groups", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/billing.ts",
          status: "modified",
          insertions: 8,
          deletions: 2,
          binary: false,
          category: "source",
        },
        {
          path: "src/notifications.ts",
          status: "modified",
          insertions: 5,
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
        summary: "Adds billing retry scheduling",
        important: true,
        patchCoverage: "full",
      },
      {
        path: "src/notifications.ts",
        status: "modified",
        category: "source",
        summary: "Sends retry failure notifications",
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
        summary: "Adds billing retry scheduling",
      },
      {
        id: "notifications",
        label: "notifications",
        type: "feat",
        files: ["src/notifications.ts"],
        summary: "Sends retry failure notifications",
      },
    ];
    const harness: CommitMessageHarness = {
      async generateCommitDraft() {
        return {
          message: "feat(billing): add retry scheduling",
          coveredFiles: ["src/billing.ts", "src/notifications.ts"],
          coveredGroups: ["billing", "notifications"],
        };
      },
    };

    await assert.rejects(
      generateCommitMessage({ manifest, summaries, groups, harness }),
      /body/i,
    );
  });

  it("passes known issue refs through for generated commit messages", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/auth.ts",
          status: "modified",
          insertions: 4,
          deletions: 1,
          binary: false,
          category: "source",
        },
      ],
    };
    const summaries: FileSummary[] = [
      {
        path: "src/auth.ts",
        status: "modified",
        category: "source",
        summary: "Fixes auth session refresh",
        important: true,
        patchCoverage: "full",
      },
    ];
    const groups: ChangeGroup[] = [
      {
        id: "auth",
        label: "auth",
        type: "fix",
        files: ["src/auth.ts"],
        summary: "Fixes auth session refresh",
      },
    ];
    const harness: CommitMessageHarness = {
      async generateCommitDraft({ issueRefs }) {
        assert.deepEqual(issueRefs, ["AUTH-123"]);
        return {
          message: "fix(auth): refresh expired sessions\n\nRefs AUTH-123",
          coveredFiles: ["src/auth.ts"],
          coveredGroups: ["auth"],
        };
      },
    };

    const result = await generateCommitMessage({
      manifest,
      summaries,
      groups,
      harness,
      issueRefs: ["AUTH-123"],
    });

    assert.equal(result.draft.message.endsWith("Refs AUTH-123"), true);
  });

  it("rejects generated commit messages that invent issue refs", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/auth.ts",
          status: "modified",
          insertions: 4,
          deletions: 1,
          binary: false,
          category: "source",
        },
      ],
    };
    const summaries: FileSummary[] = [
      {
        path: "src/auth.ts",
        status: "modified",
        category: "source",
        summary: "Fixes auth session refresh",
        important: true,
        patchCoverage: "full",
      },
    ];
    const groups: ChangeGroup[] = [
      {
        id: "auth",
        label: "auth",
        type: "fix",
        files: ["src/auth.ts"],
        summary: "Fixes auth session refresh",
      },
    ];
    const harness: CommitMessageHarness = {
      async generateCommitDraft() {
        return {
          message: "fix(auth): refresh expired sessions\n\nRefs AUTH-999",
          coveredFiles: ["src/auth.ts"],
          coveredGroups: ["auth"],
        };
      },
    };

    await assert.rejects(
      generateCommitMessage({ manifest, summaries, groups, harness }),
      /invented issue ref AUTH-999/i,
    );
  });

  it("rejects breaking changes without a breaking marker or footer", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/api.ts",
          status: "modified",
          insertions: 10,
          deletions: 4,
          binary: false,
          category: "source",
        },
      ],
    };
    const summaries: FileSummary[] = [
      {
        path: "src/api.ts",
        status: "modified",
        category: "source",
        summary: "Renames exported API methods",
        important: true,
        patchCoverage: "full",
      },
    ];
    const groups: ChangeGroup[] = [
      {
        id: "api",
        label: "api",
        type: "feat",
        files: ["src/api.ts"],
        summary: "Renames exported API methods",
        risk: "BREAKING: exported method names changed",
      },
    ];
    const harness: CommitMessageHarness = {
      async generateCommitDraft() {
        return {
          message: "feat(api): rename exported methods",
          coveredFiles: ["src/api.ts"],
          coveredGroups: ["api"],
        };
      },
    };

    await assert.rejects(
      generateCommitMessage({ manifest, summaries, groups, harness }),
      /breaking change/i,
    );
  });

  it("rejects invalid generated messages before git commit", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/app.ts",
          status: "modified",
          insertions: 2,
          deletions: 1,
          binary: false,
          category: "source",
        },
      ],
    };
    const summaries: FileSummary[] = [
      {
        path: "src/app.ts",
        status: "modified",
        category: "source",
        summary: "Updates app behavior",
        important: true,
        patchCoverage: "full",
      },
    ];
    const groups: ChangeGroup[] = [
      {
        id: "app",
        label: "app",
        type: "feat",
        files: ["src/app.ts"],
        summary: "Updates app behavior",
      },
    ];
    const harness: CommitMessageHarness = {
      async generateCommitDraft() {
        return {
          message: "updated app behavior",
          coveredFiles: ["src/app.ts"],
          coveredGroups: ["app"],
        };
      },
    };

    await assert.rejects(
      generateCommitMessage({ manifest, summaries, groups, harness }),
      /conventional commit header/i,
    );
  });

  it("uses repo commitlint validation when configured", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/app.ts",
          status: "modified",
          insertions: 2,
          deletions: 1,
          binary: false,
          category: "source",
        },
      ],
    };
    const summaries: FileSummary[] = [
      {
        path: "src/app.ts",
        status: "modified",
        category: "source",
        summary: "Updates app behavior",
        important: true,
        patchCoverage: "full",
      },
    ];
    const groups: ChangeGroup[] = [
      {
        id: "app",
        label: "app",
        type: "feat",
        files: ["src/app.ts"],
        summary: "Updates app behavior",
      },
    ];
    const harness: CommitMessageHarness = {
      async generateCommitDraft() {
        return {
          message: "feat(app): update behavior",
          coveredFiles: ["src/app.ts"],
          coveredGroups: ["app"],
        };
      },
    };
    const validated: string[] = [];

    await generateCommitMessage({
      manifest,
      summaries,
      groups,
      harness,
      commitlint: {
        async validate(message) {
          validated.push(message);
          return { ok: true };
        },
      },
    });

    assert.deepEqual(validated, ["feat(app): update behavior"]);
  });

  it("opens the generated message for editing when edit mode is requested", async () => {
    const manifest: ChangeManifest = {
      files: [
        {
          path: "src/app.ts",
          status: "modified",
          insertions: 2,
          deletions: 1,
          binary: false,
          category: "source",
        },
      ],
    };
    const summaries: FileSummary[] = [
      {
        path: "src/app.ts",
        status: "modified",
        category: "source",
        summary: "Updates app behavior",
        important: true,
        patchCoverage: "full",
      },
    ];
    const groups: ChangeGroup[] = [
      {
        id: "app",
        label: "app",
        type: "feat",
        files: ["src/app.ts"],
        summary: "Updates app behavior",
      },
    ];
    const harness: CommitMessageHarness = {
      async generateCommitDraft() {
        return {
          message: "feat(app): update behavior",
          coveredFiles: ["src/app.ts"],
          coveredGroups: ["app"],
        };
      },
    };
    const edited: string[] = [];

    const result = await generateCommitMessage({
      manifest,
      summaries,
      groups,
      harness,
      edit: true,
      editor: {
        async edit(initialValue) {
          edited.push(initialValue);
          return "feat(app): refine behavior";
        },
      },
    });

    assert.deepEqual(edited, ["feat(app): update behavior"]);
    assert.equal(result.draft.message, "feat(app): refine behavior");
  });
});
