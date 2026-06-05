import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getRendererOptions, selectRenderer } from "../src/index.ts";

describe("ui renderer selection", () => {
  it("uses the interactive renderer for interactive TTY output", () => {
    assert.equal(
      selectRenderer({
        stdoutIsTty: true,
        env: {},
      }),
      "interactive",
    );
  });

  it("uses the plain renderer for CI and non-TTY output", () => {
    assert.equal(
      selectRenderer({
        stdoutIsTty: false,
        env: {},
      }),
      "plain",
    );
    assert.equal(
      selectRenderer({
        stdoutIsTty: true,
        env: { CI: "true" },
      }),
      "plain",
    );
  });

  it("uses the JSON renderer when requested", () => {
    assert.equal(
      selectRenderer({
        stdoutIsTty: true,
        env: { CI: "true" },
        json: true,
      }),
      "json",
    );
  });

  it("disables decorative color when NO_COLOR is set", () => {
    assert.deepEqual(
      getRendererOptions({
        stdoutIsTty: true,
        env: { NO_COLOR: "1" },
      }),
      {
        kind: "interactive",
        color: false,
        spinners: true,
      },
    );
  });
});
