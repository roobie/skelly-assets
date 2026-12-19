@AGENTS.local.md

# Agent rules for skelly-assets

Work here runs through dev-proc. These rules add to it and to `README.md`.

## Priorities

Clean code (maintainability), internal consistency, proper engineering practice and overarching coherence come first.
A short cut is debt that accrues interest as the library grows: doing the proper thing now is always cheaper than
deferring it.

While this library is pre-pre-alpha, and its consumers with it, each consumer pins a release and moves the pin on
purpose, reading that release's notes, so the library owes no backwards compatibility: a model, tool command or
exported symbol that is replaced is deleted, with no alias, re-export, wrapper or migration shim left behind, since
each is weight to maintain and the consumer pays for the change once, at that move, either way. The consumer is still
told what to do at that move: a released model id that is renamed or merged goes in `models/renames.json`, a released
model with no successor gets a `Drop` step, and every other breaking change, a move of a path
`tools/consumerPaths.mjs` lists among them, carries its `Upgrade:` step (`changes/README.md`), because each costs a
line and saves the consumer a hunt. This lapses when the owner calls the library stable.

## Where the records live

The dev-proc work dir is `.work` in the project's dert shelf (`dert shelf`), a git repo of its own pushed to the
owner's git server, and each clone points at it with `git config dev-proc.root`. The records sit beside the review
sheets the owner reads through dert, from any host, and stay out of this repo's public history.

One writer keeps them from drifting: a subagent reports its evidence, decisions, learnings and deferred work, and the
lead writes them to the shelf, commits there and pushes. Commits in this repo carry no unit ids, because the records
are private and this history is public; the unit's evidence on the shelf names its PRs and commits instead.

## Curation

A model is curated toward a sourced reference, in steps that each ship as their own PR with a change note
(`changes/README.md`): sa#502 took the military cargo truck toward the Ural-4320 that way, starting with its cab.
Every figure taken from the reference is cited in the change note, so a later reader can tell a sourced value from a
guess.

A PR that adds or changes a model carries its model sheet, the tiles `tools/model-sheet.mjs` draws of the rows it means
to change (or the picture `tools/README.md` names for what the change moves, such as a pose or a driver's view): its
author draws and reads it before offering the PR, and the PR body shows it. The checks return numbers, and a fault every
number passes shows in the picture. An author also misreads their own picture, seeing faults that are not there and
missing ones that are, so the reviewer reads it too; where a second opinion is wanted, a reader given only the pictures
(the sheet with the sourced reference, or for a change main's sheet of the same rows) and asked to list what differs is
cheap, and its list, not its count, is what to act on. Author and reviewer read it for faults (a part floating, buried
or misplaced); whether it looks right stays the owner's call. The picture is published as an asset of the `pr-previews`
prerelease, so no binary enters the history: `gh release upload pr-previews <file>`, the file named `pr<N>-<what>.png`,
and the PR body embeds the asset's URL. Unlike the owner's review sheets, which carry private calls and stay on the
shelf, it shows only the model's own render, so it may go public. A reference photograph, or a picture composed over
one, stays out of the PR as it stays out of the repo (`tools/packages/gun-authoring-tool/docs/tracing.md`): it is not
ours to redistribute.

## Drive

- host: what the host can carry and everything else that names it (parallelism, the models per role, the review
  tool, the resource scope heavy commands run in, where build output goes) is named under `## Drive` in its untracked
  `AGENTS.local.md`
- roles: each role (planner, coder, reviewer) runs the model the host assigns it. Every review (a unit's review, a
  verify pass, the check of a recommendation before it reaches the owner, the overarching review) runs as the
  `reviewer` role from the branch's worktree, so a review is never the author's own model reading its own work. The
  brief carries what git would say (the diff, the log, the files changed), names the read-only tools the reviewer may
  use, since not every runtime enforces them and a review must not change what it reviews, and names the output
  wanted: findings, a verdict per finding, or a verdict per recommendation. Its final message is saved on the shelf
  beside the unit's other evidence
- load: builds, renders, tests and sweeps run in the host's resource scope, because the host is shared and parallel
  cold builds once starved it; plain git stays outside the scope
- build output: outside the checkout, where the host keeps regenerable bulk, so worktrees do not fill the disk
- integrate: a PR merges once CI is green on current main and its review is addressed; then the branch, its
  worktree and its build output are pruned
- batching: every merge runs a clean build of the library on main, and a PR that touches anything but Markdown runs
  two more besides (a change to a tool's code, comments included, regenerates every model that tool makes), so a
  cosmetic fix to a code file (a comment's wording, a stale name) waits on the backlog to ride with the next PR that
  changes the file, so a PR takes up such items naming its files before it pushes, and fixes found together ship
  together; whatever still waits at the overarching review ships then as one PR. A comment that misleads into wrong
  code is a defect and ships now. A push cancels the PR's running CI, so a review's findings land in one push
- owner-only: looks judged by eye, which reference a model follows, scope, and anything sent to another project. A
  pass's calls go on one dert review sheet, never a blocking question, and work that does not wait on them goes on
- pull rule: harness, CI, tooling or records work starts only when a model being curated needs it, it is a defect on
  main, or the owner asked for it; otherwise it waits in the backlog
- cost: a unit that changes a build records what it does to build time and output size in its evidence, so the
  library's growth stays visible PR by PR; one that changes what a consumer downloads may also put the size in its
  change note (`changes/README.md`), since download size is what a consumer notices
- cadence: every third merge to main an overarching review runs (below); each merge logs "drive: merge n of 3 since
  the review at <commit>" on `project/asset-library`

## Overarching review

Unit reviews see one diff; this sees the whole library, to catch drift between what it says about itself and what it
is while that is cheap to fix.

It checks:
1. models and code against records: accepted decisions still hold and their refs point at what carries them; no
   change acts against or outside a decision; learnings are still true
2. records against each other: contradicting or silently superseded decisions; backlog items stale, done or duplicated
3. the library against itself: a part shared by several models is pressed once; one idiom for one thing across
   families (pins, panes, raked glass, fittings); the same term for the same thing in models, tools and notes
4. docs against code: `README.md`, this file, `changes/README.md`, open units' docs and comments against what the
   models and tools do

Either side can be wrong, and each finding says which and why. Not a bug hunt, a re-review of unit diffs or a
redesign: a settled call that no longer fits goes to the owner. The report goes on the shelf beside the project; each
finding becomes a backlog item, a record or doc error is fixed directly (a code comment's under `batching`), and calls
for the owner go on one sheet.
