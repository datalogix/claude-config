# datalogix

Ships the skills, so they are invoked as `/datalogix:<name>`.
`/datalogix:commit`, `/datalogix:pr`, `/datalogix:issue`,
`/datalogix:ci`, `/datalogix:feedback` and `/datalogix:cleanup` also
start when you ask in plain words ("faz o commit", "abre o PR", "cria
uma issue", "o CI quebrou", "trata os comentários do PR", "limpa as
branches"), never on Claude's own
initiative; they still show the preview and wait for your confirmation.
`/datalogix:review`, `/datalogix:sweep` and `/datalogix:release` start
only from the command. Skills are
prompts in Portuguese, one folder each under `mods/datalogix/skills/`;
this mod has no hooks, so it has no `claude plugin test` in the
`test` script; `tests/skills.test.js` and `tests/license.test.js`
check its skills.

- `review/` — `/datalogix:review`: step-by-step review of Laravel
  packages and applications, JS/TS libraries and JS/TS applications
  (Nuxt, Next, Vue or React with Vite, Node). It takes `status`,
  `report [<mode>]`, `reset [<mode>]`, a focus mode with an optional
  folder, a single step, or a folder. Run `/datalogix:review help` for
  details.
  At the start of a session it fetches the default branch. If the
  current branch is behind it, it offers `git pull --ff-only` on the
  default branch with a clean tree (not in `report`), and otherwise
  only warns.
  It never suggests adding a community file (`FUNDING.yml`,
  `SECURITY.md`, issue templates...) that the organization's public
  `<owner>/.github` repository already provides as the default.
  After each step it suggests one commit per feature or fix
  (refactoring and formatting apart), in the commits' language
  (below), as unchecked items. The ones you check are made through
  `/datalogix:commit`'s flow, which it reads and follows from step 2
  after its step 1 state checks: one preview, nothing committed before
  you confirm, never a push; their hashes go in the progress file.
  Checking "Seguir para o próximo passo depois dos commits" moves on
  once they are all made; when the project type checks git before
  each step, they must all be made first. The closing step, and the
  end of a single step or a focus mode, ask whether to run
  `/code-review` on the changes, and `/security-review` too, already
  checked, when the changes touch sensitive areas (auth, validation,
  raw queries, uploads, session, headers, secrets, dependencies) and
  there are commits `origin/HEAD` does not have yet, since it only
  reviews those. The checked ones run in the same session: their
  reviewers are subagents that do not see the review's conversation.
  Every finding is shown, unfiltered, in one extra report, with the ones
  that repeat a refused item or a project decision marked as such;
  `/code-review ultra` is only mentioned, for you to run.
  - `SKILL.md` — the command itself
  - `types/` — rules per project type (`laravel-package`, `laravel-app`,
    `js-library`, `js-app`)
  - `steps/` — one checklist per review step, plus extra checklists
    (`http`, `jobs`) applied in the `code` step; the JS types use
    `code-js` for their `code` step, JS/TS applications also
    `production-js` for `production`, and libraries `pack` where
    Laravel packages use `install`
  - `modes/` — focus modes (`docs`, `naming`, `tests`, `deps`) and the
    `report` mode
  - `templates/LICENSE` — license model for packages; must match the
    root `LICENSE` (checked by `tests/license.test.js`)
- `issue/` — `/datalogix:issue`: turns a free-form task description into
  a GitHub issue split by responsibility, using the project's
  `CLAUDE.md` and `README.md` as context. It checks for duplicates
  among open and closed issues (commenting on one adds only what is
  new) and follows the project's issue templates, or the
  organization's in `<owner>/.github`. It fixes the description's
  spelling and keeps every piece of information, copying errors,
  logs, code and names as they are. The preview lets you pick labels
  (suggested ones come checked; missing ones you pick
  are created, `claude`, `claude-plan` and `rollback` with the
  `datalogix/workflows` colors and descriptions) and optionally
  add `claude` or `claude-plan` to trigger the `datalogix/workflows`
  Claude workflow. `rollback`, which rolls back the environment of an
  `env:production` or `env:staging` label as soon as the issue is
  created and does nothing without one, is never
  suggested and comes last, unchecked. The issue is created with `gh`
  only after confirmation. `/datalogix:issue #123` rewrites an
  existing issue the same way, keeping its labels except the ones
  you check to remove, and warns when the current repository is a
  fork, since a bare `#123` points at the fork's issue. `-R
  <owner/repo>` opens the issue in another repository, and a link to
  an issue works like `#123`. In the current repository, the preview
  can also create the issue's branch (`feat/<number>-<slug>`, or
  `fix/` for a bug) from the default branch, without upstream, so
  `/datalogix:pr` finds the issue and offers the push. Run
  `/datalogix:issue help` for details.
- `pr/` — `/datalogix:pr`: opens the current branch's pull request in
  the format of Claude's pull requests in `datalogix/workflows`: a
  title in the project's commit format and _Resumo_, _Motivação_ (with
  `Closes #<number>`), _Plano de Testes_ and _Observações_ (titles
  follow the project's language), or the project's pull request
  template. It finds the issue from the argument or the branch name (a
  number taken from the branch is always confirmed: checked when the
  commits match the issue's title, unchecked with a warning otherwise),
  checks the diff against its acceptance criteria and, in the usual
  case, asks nothing before one preview. The test plan comes from the
  test and lint commands run in the session on the current code; with
  none, the preview offers the project's test and lint scripts, checked,
  which run before anything is sent (never ones that change files). The
  motivation comes from the arguments, the conversation or the commit
  bodies, and the push, a number taken from the branch, the language
  and format questions and creating the issue first with
  `/datalogix:issue` are all items of that same preview. Only a branch
  name that ends in a date or a closed issue given as `#<number>` is
  asked before it. Only after confirmation does it push the
  branch, if you checked that, never with `--force`, and create the
  pull request with `gh`. `--base <branch>` targets another branch and
  `--draft` opens a draft. When the branch already has an open pull
  request, it rewrites that one's _Resumo_ and _Plano de Testes_ from
  the whole diff instead, keeping the rest of the description, the
  labels and the draft state, offers to rewrite a _Motivação_ or
  _Observações_ the diff made outdated, and runs `gh pr edit` only
  after confirmation. When the branch's pull request was already merged
  and the branch has nothing beyond it, it opens nothing and suggests
  `/datalogix:cleanup <branch>`. Run `/datalogix:pr help` for details.
- `commit/` — `/datalogix:commit`: commits the staged changes with a
  message in the project's commit format, following the project's recent
  commits (e.g. whether it uses a scope). With nothing staged, it
  suggests one commit per feature or fix, unchecked, and makes only
  the ones you check, all shown in one preview and confirmed at once
  or one by one; you can also make a single commit of everything, or
  pick the changed files one by one. When all the changes make one
  commit, it skips that question and goes straight to the preview, and
  an undefined language or format is asked in the preview too, so the
  usual commit takes one answer. The format question shows, as
  information only, the format of the last 20 commits. It never stages with `git add
  -A`, and cancelling unstages what it staged. `grupos: <title>
  (<files>); ...` starts from a split you give. The preview also
  points out files that look generated (`dist/`, `vendor/`, minified
  files), a commit that depends on an unchecked or later one, and one
  whose content, split by hunk, was never tested. It warns about changes
  left out of the commit, commits straight to the default branch and
  parts of the diff that look sensitive, asks whether to keep a branch
  name that ends in a date (`review/2026-11-01`), suggesting a rename
  (`/datalogix:pr` and `/datalogix:review` ask too; a branch already on
  the remote only gets a warning), and suggests splitting a diff that
  mixes unrelated changes (not when a staged file also has unstaged
  changes). A file with changes for more than one commit is split by
  hunk (`git apply --cached`), never touching the working tree. It adds
  an authorship trailer only when the session's instructions ask for
  one, and shows it in the preview. Only after confirmation does it run
  `git commit -F`, never with `--amend` or `--no-verify`, and it never
  pushes. Run `/datalogix:commit help` for details.
- `ci/` — `/datalogix:ci`: diagnoses the latest failed CI run of the
  current branch, of a pull request (`#<number>`) or a given run,
  looking first at the run of the current (or the pull request's head)
  commit. A run that passed stops it, one still in progress is diagnosed
  from the jobs that already failed, and a run link from another
  repository is refused. It reads only the failed jobs' logs and
  classifies each failure as caused by the change, pre-existing, flaky
  or infrastructure. For failures the change caused in the code checks
  (Pint, PHPStan, Pest/PHPUnit, the `lint`, `test`, `typecheck` and
  `build` scripts, `composer audit`, the Node audit) it proposes
  fixes, applies only the ones you check and runs just what failed to
  validate them. Only if you
  check them does it reproduce a failure locally (when no log can be
  read) or rerun the failed jobs (`gh run rerun --failed`). It never
  commits, pushes or comments; on `claude/` branches,
  `datalogix/workflows`' `claude-fix-ci` already fixes failures on its
  own. Run `/datalogix:ci help` for details.
- `feedback/` — `/datalogix:feedback`: gathers what is still pending
  in the review of the current branch's pull request (or `#<number>`):
  unresolved review threads (where the code review of
  `datalogix/workflows`' `claude-review` comments too), the last review
  of each author that requests changes or comments and the open
  findings of its security review (decoded from the comment's hidden
  line). It refuses when the current
  branch is not the pull request's, offers `git pull --ff-only` when
  the branch is only behind the remote (`claude-fix-ci` and
  `claude-fix-security` push on their own), drops what the local code
  already solves, merges duplicates and lists the rest as fixes
  (recommended) or debatable ones, with questions listed apart for you
  to answer on GitHub. It applies only what you check and validates
  with the formatter, PHPStan, the related tests and the `lint` and
  `typecheck` scripts. It never commits, pushes, comments or resolves
  threads. Run `/datalogix:feedback help` for details.
- `cleanup/` — `/datalogix:cleanup`: deletes the local and `origin`
  branches of merged pull requests (all of them, or `<branch>`),
  skipping fork pull requests, the default branch and any branch with
  an open pull request. A branch goes only when it has nothing beyond
  the merged pull request's head (locally, `git merge-base
  --is-ancestor`; on the remote, the same commit), so `git branch -D`
  is safe even after a squash merge. The current branch goes only after
  switching to the updated default branch, never with uncommitted
  changes; one open in another worktree stays. Local branches come
  checked and remote ones unchecked; `git push origin --delete` runs
  one branch at a time, which the `guard` mod lets through for a merged
  pull request. Run `/datalogix:cleanup help` for details.
- `release/` — `/datalogix:release`: publishes a version of a
  package (Packagist reads git tags) as a tag and a GitHub release.
  It needs the default branch, with a clean tree and in sync with
  `origin` (it offers `git pull --ff-only` when only behind). From the
  highest `X.Y.Z` or `vX.Y.Z` tag, keeping its prefix, it recommends
  the next version from the Conventional Commits since it, with the
  rules of `datalogix/workflows`' `package-release`: a breaking
  change is major, `feat` minor and the rest patch; before 1.0.0, a
  breaking change and `feat` are minor. Without types it asks,
  recommending patch; the first release asks between `v0.1.0` and
  `v1.0.0`. The notes, in the team language, group the commits into
  breaking changes, features, fixes and other changes, each with its
  pull request or commit, plus a compare link. Only after
  confirmation does it run `gh release create --target <SHA>`
  (optionally as a draft), which creates the tag on GitHub. It never
  pushes commits, moves or deletes tags, edits `composer.json` or
  `package.json`, or publishes to npm, and it stops when the project's
  workflows call `package-release.yml`, whose release pull request
  releases instead. Run `/datalogix:release help` for details.

- `sweep/` — `/datalogix:sweep`: applies one described change (a
  `phpunit.xml` attribute, a `composer.json` block, a CI input) to
  several sibling repositories, one branch and one pull request each.
  It offers the git repositories next to the current one, unchecked
  and grouped by kind (Laravel package, Laravel app, JS), plus other
  paths, at most 10 per run. A read-only check per repository (GitHub
  `origin`, `fetch`, the files on `origin/<default>`) skips the ones
  where the change already exists or does not apply. After
  confirmation it creates a worktree in each repository's
  `.claude/worktrees/sweep-<slug>`, on `<type>/<slug>` from
  `origin/<default>`, and makes the change there with one subagent per
  repository, which runs the formatter on the changed files and the
  tests, never committing. The main checkouts are never touched. A
  summary table (applied, tests, diff stat) ends with one item per
  repository to commit, push and open the pull request (recommended
  when the tests passed), the full diffs and the cleanup of the
  worktrees. The pull requests share a title and use the `/datalogix:pr`
  description; it never force-pushes or merges. Run
  `/datalogix:sweep help` for details.
- `design/` — `/datalogix:design`: the interface conventions for
  creating or changing a screen, a form, a table or a component. Unlike
  the other skills, Claude also loads it on its own when the task is
  interface work. It reads the stack from `composer.json` and
  `package.json` (TALLKit, Livewire, Filament, Inertia with Vue or
  React, Tailwind 3 or 4), reuses the project's components (with
  `datalogix/tallkit`, its `<tk:...>` components, reading only the
  docs under `vendor/datalogix/tallkit/docs/` it needs, never
  publishing its views), and follows the project's visual direction
  instead of inventing one. It holds no colors or fonts of its own:
  in a project without a direction, or for a new look, it suggests one
  before coding (HEX colors with their contrast, a font pair and type
  scale, spacing, the screen's blocks and interaction), drawing on the
  `frontend-design` skill when installed and avoiding the usual tells
  of AI-generated design; a design brief you bring keeps your choices,
  with only clichés, contrast failures and gaps fixed. Adding that
  direction to a `## Design` section of the project's `CLAUDE.md` is
  offered, checked, and done only if left checked. It applies the screen
  conventions: forms, tables, loading, empty and error states, feedback,
  pt-BR texts, mobile first and accessibility. With the Chrome DevTools
  MCP it opens the screen (reading only `APP_URL` from `.env`), takes
  screenshots at 1280px and 375px, reads the console and fixes what is
  clearly broken, at most twice; without it, it lists what to check.
  It never adds dependencies or commits. Reviewing a whole project's
  front-end stays in the `frontend` step of `/datalogix:review`.

`/datalogix:issue`, `/datalogix:pr`, `/datalogix:ci`,
`/datalogix:feedback`, `/datalogix:cleanup`, `/datalogix:release` and
`/datalogix:sweep` need the
[`gh`](https://cli.github.com) CLI, logged in with access to the
repository. `/datalogix:issue`, `/datalogix:commit` and
`/datalogix:pr` write in the language set in the project's
`CLAUDE.md` (e.g. `- Issues and pull requests: Portuguese`), which is
also the commits' language; without it, they use the `language`
input the project's workflows pass to `datalogix/workflows` (as in
`claude.yml`, whose default is `pt-BR`), and otherwise ask, suggesting
Portuguese, with adding that line to `CLAUDE.md` checked, so the
question comes once per project. They never guess the language from
the commit history. `/datalogix:release` does the same for its
notes, and `/datalogix:review` for the commits it suggests, keeping
the result in the progress file.
The commit format, which pull request titles follow too, comes from
a `- Commits: Conventional Commits` or `- Commits: no type prefix`
line in `CLAUDE.md`, the same line the `core` mod's conventions
follow; without it, `/datalogix:commit`, `/datalogix:pr` and
`/datalogix:review` ask, showing the title in each format (and, when
the language is undefined too, in each language, four options in
one question), recommend no type in apps and Conventional Commits in
packages, and offer to add the lines to `CLAUDE.md`, checked.
Conventional Commits types stay in English. The previews and questions
of issue, pr, commit, ci, feedback, cleanup, release, sweep and design end with a `## Pendências` list
(`/datalogix:review` uses it for its reports only when `topics` is
active, and always for the outdated base and dated branch questions
and the commit flow), answered in place when the [topics](topics.md)
mod is installed. Only the items checked when you send the list apply:
an item a skill marks `(recomendo)` starts checked, so sending as is
approves it, while an item a preview wrote checked is a suggestion, which
`topics` shows unchecked, so leaving one alone never removes anything.
`tests/skills.test.js`
checks that every item the skills describe parses as one.

Earlier versions copied these skills into `~/.claude/skills/` as
`/review` and `/issue`, with a `.claude-config` marker (or linked them
with `--link`). The installer installs `datalogix` and only then
removes those folders; folders the installer did not create are left
alone. If `datalogix` could not be installed, they stay
(`kept: ...`) and running the command again replaces them. When mods
are asked (first install or `--configure`), unselecting `datalogix` also
removes them. If a folder
cannot be read or removed, the error is reported, the rest of the run
goes on and it ends with "Finished with errors".

To add a skill, create `mods/datalogix/skills/<name>/SKILL.md`; Claude
Code needs no registration. `tests/skills.test.js` requires it to have
items in code spans and the `` `## Pendências` `` title. List it here, in
the README and in the `description` of this mod's `plugin.json`.
