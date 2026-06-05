# commitly

Commitly is a small git workflow assistant for the boring parts around a code
change: naming a branch, writing a Conventional Commit message, and drafting a
pull request.

The tool should make routine repository admin faster without pretending to know
things it cannot know. Git operations stay deterministic. The LLM drafts text
from real git context.

## V1 commands

```bash
commitly branch "<description>"
commitly commit
commitly commit --add <path...>
commitly commit --add-all
commitly pr
commitly pr --dry-run
commitly status
```

## Workflow

```bash
commitly branch "add billing page"

# make changes
git add .

commitly commit
commitly pr
```

Commit modes:

```bash
commitly commit              # commit files already staged with git add
commitly commit --add src    # stage src first, then commit
commitly commit --add-all    # stage all non-ignored changes, then commit
```

For teams that create branches from Jira, Linear, GitHub Issues, or another
tracker, `commitly branch` is optional. Start from the branch your tracker
created, then use Commitly for the commit and PR steps.

## What Commitly does

- Creates simple feature branches from short descriptions.
- Generates Conventional Commit messages from structured change summaries, not
  silently truncated diffs.
- Runs Commitly hooks before committing, then lets the repo's git hooks run
  normally.
- Drafts PR titles and bodies from the branch diff and commit history.
- Detects existing issue references from branch names and commit messages.

## What Commitly does not do in v1

- It does not integrate with Jira, Linear, or GitHub Issues APIs.
- It does not invent linked issues.
- It does not handle screenshots or visual evidence.
- It does not let the LLM run git commands directly.
- It does not replace code review.

## Model split

V1 starts with `claude -p` as the only harness.

- Sonnet: branch naming, PR title/body drafting, high-context summaries.
- Haiku: Conventional Commit message drafting after Commitly has collected the
  staged change context.

The harness layer should be replaceable later, but the first implementation can
stay focused on Claude.

## Implemented flags

```bash
commitly branch "<description>" --type fix
commitly commit --dry-run
commitly commit --edit
commitly commit --skip-commitly-hooks
commitly commit --skip-git-hooks
commitly pr --base main
commitly pr --closes "#123"
commitly pr --dry-run
commitly status --json
```

`commitly commit` builds a staged manifest, file summaries, change groups, and
a coverage-validated Conventional Commit message before calling `git commit`.
`commitly pr --dry-run` prints the generated title and body without creating a
pull request.

## Development

```bash
npm test
npm run typecheck
npm run build
node dist/cli.js status --json
```
