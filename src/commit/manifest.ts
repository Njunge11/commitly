export type ChangeFileStatus = "added" | "modified" | "deleted" | "renamed";

export type ChangeFileCategory =
  | "source"
  | "test"
  | "docs"
  | "config"
  | "generated"
  | "lockfile"
  | "snapshot"
  | "asset"
  | "unknown";

export type ChangeFile = {
  path: string;
  status: ChangeFileStatus;
  insertions: number | null;
  deletions: number | null;
  binary: boolean;
  category: ChangeFileCategory;
};

export type ChangeManifest = {
  files: ChangeFile[];
};

export type StagedManifestGit = {
  getStagedNameStatus(): Promise<string>;
  getStagedNumstat(): Promise<string>;
};

export async function buildStagedChangeManifest(
  git: StagedManifestGit,
): Promise<ChangeManifest> {
  const [nameStatusOutput, numstatOutput] = await Promise.all([
    git.getStagedNameStatus(),
    git.getStagedNumstat(),
  ]);
  const statsByPath = parseNumstat(numstatOutput);

  return {
    files: parseNameStatus(nameStatusOutput).map(({ path, status }) => {
      const stats = statsByPath.get(path) ?? {
        insertions: null,
        deletions: null,
        binary: false,
      };

      return {
        path,
        status,
        insertions: stats.insertions,
        deletions: stats.deletions,
        binary: stats.binary,
        category: categorizePath(path),
      };
    }),
  };
}

function parseNameStatus(output: string): Array<{ path: string; status: ChangeFileStatus }> {
  return output
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [code, firstPath, secondPath] = line.split("\t");

      if (code.startsWith("R")) {
        return { path: secondPath, status: "renamed" };
      }

      return {
        path: firstPath,
        status: parseStatus(code),
      };
    });
}

function parseStatus(code: string): ChangeFileStatus {
  switch (code) {
    case "A":
      return "added";
    case "M":
      return "modified";
    case "D":
      return "deleted";
    default:
      return "modified";
  }
}

function parseNumstat(
  output: string,
): Map<string, { insertions: number | null; deletions: number | null; binary: boolean }> {
  const stats = new Map<
    string,
    { insertions: number | null; deletions: number | null; binary: boolean }
  >();

  for (const line of output.split("\n").filter(Boolean)) {
    const [insertions, deletions, rawPath] = line.split("\t");
    const binary = insertions === "-" || deletions === "-";

    stats.set(normalizeNumstatPath(rawPath), {
      insertions: binary ? null : Number(insertions),
      deletions: binary ? null : Number(deletions),
      binary,
    });
  }

  return stats;
}

function normalizeNumstatPath(path: string): string {
  const renameMatch = path.match(/^(.+) => (.+)$/);
  return renameMatch ? renameMatch[2] : path;
}

function categorizePath(path: string): ChangeFileCategory {
  if (/(^|\/)(test|tests|__tests__)\//.test(path) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(path)) {
    return "test";
  }

  if (/^docs\//.test(path) || /\.(md|mdx|rst)$/.test(path)) {
    return "docs";
  }

  if (
    /(^|\/)(config|\.github)\//.test(path) ||
    /(^|\/)(package\.json|tsconfig\.json|eslint\.config\.[cm]?js)$/.test(path)
  ) {
    return "config";
  }

  if (/(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb)$/.test(path)) {
    return "lockfile";
  }

  if (/(\.snap$|__snapshots__\/)/.test(path)) {
    return "snapshot";
  }

  if (/\.(png|jpe?g|gif|webp|svg|ico|pdf|zip|woff2?|ttf)$/.test(path)) {
    return "asset";
  }

  if (/(\.generated\.|^generated\/|\/generated\/)/.test(path)) {
    return "generated";
  }

  if (/\.[cm]?[jt]sx?$/.test(path)) {
    return "source";
  }

  return "unknown";
}
