export type LlmModel = "haiku" | "sonnet";

export type LlmRequest = {
  model: LlmModel;
  prompt: string;
};

export type LlmHarness = {
  complete(request: LlmRequest): Promise<string>;
};

export type LlmRunner = {
  run(command: string, args: string[], options: { stdin: string }): Promise<{
    stdout: string;
  }>;
};

export function createClaudeCliHarness(runner: LlmRunner): LlmHarness {
  return {
    async complete(request) {
      let result: { stdout: string };
      try {
        result = await runner.run("claude", ["-p", "--model", request.model], {
          stdin: request.prompt,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`Claude CLI failed: ${message}`);
      }

      return result.stdout.trim();
    },
  };
}
