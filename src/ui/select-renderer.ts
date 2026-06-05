export type RendererKind = "interactive" | "plain" | "json";

export type RendererSelectionInput = {
  stdoutIsTty: boolean;
  env?: Record<string, string | undefined>;
  json?: boolean;
};

export type RendererOptions = {
  kind: RendererKind;
  color: boolean;
  spinners: boolean;
};

export function selectRenderer(input: RendererSelectionInput): RendererKind {
  if (input.json) {
    return "json";
  }

  if (input.env?.CI || !input.stdoutIsTty) {
    return "plain";
  }

  return "interactive";
}

export function getRendererOptions(input: RendererSelectionInput): RendererOptions {
  const kind = selectRenderer(input);

  return {
    kind,
    color: !input.env?.NO_COLOR && kind !== "json",
    spinners: kind === "interactive",
  };
}
