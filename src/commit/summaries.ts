import type { ChangeFile, ChangeManifest } from "./manifest.ts";

export type FileSummary = {
  path: string;
  status: ChangeFile["status"];
  category: ChangeFile["category"];
  summary: string;
  important: boolean;
  patchCoverage: "full" | "partial" | "metadata-only";
};

export type FileSummaryOptions = {
  maxPatchChars?: number;
  getPatch?(file: ChangeFile): Promise<string>;
  summarizePatch?(input: {
    file: ChangeFile;
    patch: string;
    chunkIndex: number;
    chunkCount: number;
  }): Promise<string>;
};

export async function buildFileSummaries(
  manifest: ChangeManifest,
  options: FileSummaryOptions = {},
): Promise<FileSummary[]> {
  return Promise.all(manifest.files.map(async (file) => {
    const metadataOnly = isMetadataOnlyFile(file);
    const summary = metadataOnly
      ? `${file.status} ${file.category} file ${file.path}`
      : await summarizeFilePatch(file, options);

    return {
      path: file.path,
      status: file.status,
      category: file.category,
      summary,
      important: !metadataOnly,
      patchCoverage: metadataOnly ? "metadata-only" : "full",
    };
  }));
}

async function summarizeFilePatch(
  file: ChangeFile,
  options: FileSummaryOptions,
): Promise<string> {
  if (!options.getPatch || !options.summarizePatch) {
    return `${file.status} ${file.category} file ${file.path}`;
  }

  const patch = await options.getPatch(file);
  const chunks = chunkText(patch, options.maxPatchChars ?? patch.length);
  const summaries = await Promise.all(
    chunks.map((chunk, chunkIndex) =>
      options.summarizePatch?.({
        file,
        patch: chunk,
        chunkIndex,
        chunkCount: chunks.length,
      }),
    ),
  );

  return summaries.join("\n");
}

function chunkText(text: string, maxChars: number): string[] {
  if (text.length === 0) {
    return [""];
  }

  const chunks: string[] = [];
  for (let index = 0; index < text.length; index += maxChars) {
    chunks.push(text.slice(index, index + maxChars));
  }
  return chunks;
}

function isMetadataOnlyFile(file: ChangeFile): boolean {
  return (
    file.binary ||
    file.category === "generated" ||
    file.category === "lockfile" ||
    file.category === "asset" ||
    file.category === "snapshot"
  );
}
