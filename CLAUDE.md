# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`claude-config`: Datalogix's Claude Code setup, installed with
`npx --allow-git=root github:datalogix/claude-config#main` (no npm publish). It ships mods, i.e. Claude Code plugins
(`mods/`), including the `datalogix` mod that holds the skills, plus the installer that puts them in place
(`bin/cli.js`).

## Commands

```bash
npm install
npm test                                  # Vitest for tests/ + `claude plugin test` per mod with hooks (needs claude)
npx vitest run tests/cli-install.test.js  # one installer test file
npx vitest run tests/cli-update.test.js -t "renamed"  # installer tests whose name matches
claude plugin test mods/topics            # one mod's tests (*.test.ts/tsx under the folder)
npm run lint                              # eslint . && prettier --check .
npm run format                            # prettier --write . && eslint . --fix
node bin/cli.js --link                    # install from this clone: edits apply after /reload-plugins
```

`claude plugin validate` warns that mods have no `version`; that is intended (see below).

## CI

- `.github/workflows/ci.yml` runs `npm run lint` and actionlint (`ACTIONLINT_VERSION`, bumped by hand) in `lint`, on
  Ubuntu and the LTS Node, and `claude plugin validate` for the root and each mod plus `npm test` in `test`, on Ubuntu
  (Node 22 and LTS), installing the latest Claude Code. It also runs weekly (`schedule`), so a Claude Code release
  that breaks something shows up without a push. The `windows` job runs only `tests/quote.test.js`,
  `tests/quote-cmd.test.js` and `tests/options.test.js`, which need no fake `claude` shell script, and
  `node bin/cli.js --help`. `tests/mods.test.js` checks that the test files it names exist. The `minimum-node` job
  installs only the runtime dependencies on Node 22.0.0 and runs `node bin/cli.js --help` and `update` with no `claude`:
  `engines.node` is the runtime's minimum, and the dev tools need `^22.13.0`, `^24` or `>=26`.
- `all-checks` aggregates the jobs; nothing requires it, since `main` has no branch protection. Add a new job to its
  `needs`.
- Dependabot (`.github/dependabot.yml`), each in one group: GitHub Actions weekly (`ci:` commits), npm monthly
  (`chore:`), ignoring majors of `@types/node`, which stays at the minimum Node (`engines.node`), and of `typescript`,
  since typescript-eslint does not support TS 7.
- `@clack/prompts`, the only runtime dependency, is pinned exactly to the version CI tests: the lockfile does not reach
  whoever installs with `npx`, so a range would ship a new 1.x untested. Dependabot still bumps it, through CI.

## Architecture

What each mod and skill does is in `docs/`, in the skills' own `SKILL.md` and in the code; this section keeps the
rules that are not visible there and break something when forgotten.

### Installer (`bin/`)

- How a run behaves (first install, `--configure`, `--link`, updates, new mods) is in `bin/cli.js`, and for users in
  the README and `docs/development.md`. Unknown commands or flags are errors, and any failed step ends with
  "Finished with errors" and exit code 1.
- Mods go through the `claude` CLI only, never by writing Claude Code's files (`warnOldOptions` only reads
  `settings.json`). Option answers go through stdin, never argv.
- A failure listing the installed mods or the marketplaces (`runClaudeList`), or a reply that is not a JSON list,
  stops the mods part of the run: an empty list would read as nothing installed.
- Only the user scope of this marketplace's mods counts as installed (`listInstalledModIds`): `plugin list` also lists
  other projects' installs, which the installer must neither update nor uninstall.
- Options: only options already configured and answers that differ from the default are stored (`valuesToStore`,
  `bin/options.js`), so a later change of default reaches whoever never chose one. That is also why a new option of an
  installed mod is not asked: nothing tells it from one answered with its default. The question for an option never
  configured starts from this checkout's `plugin.json` default (`initialValue`), not the installed version's.
- Every `claude` call (`runClaude`) has a timeout (`CLAUDE_TIMEOUT_MS`; tests lower it with
  `DATALOGIX_CLAUDE_TIMEOUT_MS`), SIGTERM then SIGKILL, and runs with `GIT_TERMINAL_PROMPT=0`, so a hung network call
  or a git asking for credentials fails the step instead of freezing the installer. After `exit` it waits for `close`
  only `CLAUDE_CLOSE_GRACE_MS`, since a child of `claude` may hold the output open.
- On Windows, npm's `claude.cmd` runs through `cmd` with `cmdLine`/`quoteForCmd` (`bin/quote.js`), tested against the
  real `cmd.exe` only in the `windows` CI job (`tests/quote-cmd.test.js`).
- The migration code (`RENAMED_MODS`, `removeOldSkills` and the old skills handling in `run`, `warnOldOptions`) is
  temporary: remove it, with its tests and docs, once every team machine has run the installer. That is the user's
  call; ask before removing it. A renamed mod's old name is uninstalled (`--keep-data`) only after the new one is
  installed, and the new one is installed only after the marketplace update succeeded, since an older marketplace may
  not list it.
- Tests: `tests/cli-install.test.js` and `tests/cli-update.test.js` run the real CLI without a TTY, with a temporary
  `HOME` and a fake `claude` on `PATH`; `tests/cli-interactive.test.js` mocks `@clack/prompts`. The shared setup is in
  `tests/helpers/cli.js`. The fake is one executable, `tests/helpers/fake-claude`, sourcing each test's replies:
  macOS assesses every new executable on its first run, which took seconds per test. Test new installer behavior the
  same way, and pure helpers directly. `tests/cli-install.test.js` also runs the CLI from a copy holding only
  `package.json` and its `files`: a new file the installer reads at runtime must be listed there.

### Mods (`mods/<name>/`)

- `core` has no folder here: it is a `git-subdir` entry of the marketplace pointing at `plugins/core` of
  `datalogix/workflows`, with no `ref`, pinned by `tests/mods.test.js`. The stack plugins (`laravel`, `js`) stay out:
  in the user scope they would load in every project, including those of the other stack.
- Adding a mod: follow "Adding a mod" in `docs/development.md`; `tests/mods.test.js` checks every step.
- Never add `version` to `plugin.json` or to the marketplace entry: without it, the commit SHA is the version, so every
  push reaches `update`.
- Mod tests (`*.test.ts(x)` next to the modules, using `'claude-code/testing'`) run only with `claude plugin test`,
  never with Vitest, which is limited to `tests/`. The exception: `tests/skills.test.js` imports
  `mods/topics/hooks/parse.ts`, so that file must not import `'claude-code'`.
- `mods/*/.claude-plugin/types/` is generated by Claude Code when it loads the mod, and is git- and eslint-ignored. So
  there is no `typecheck` script, and Vitest loads no tsconfig (`oxc: { tsconfig: false }`): in CI the types do not
  exist. Plugin state is declared in `types/index.d.ts`, pointed to by the `types` field of `plugin.json`.
- The test engine has no `$.process` nor `$.session.cwd`: logic that needs them is written as a pure function taking a
  reader (`protectedPush` in `guard`) and tested on it.
- `guard` must fail closed: its `.catch` refuses the command when the hook throws, and a failed lookup keeps the block
  or asks. Keep `docs/mods/guard.md` in sync with `hooks/guard.ts`.
- `mods/status/hooks/register.ts` copies the Markdown helpers of `mods/topics/hooks/parse.ts` (`FENCE`, `QUOTE`,
  `LIST_ITEM`, `TABLE_ROW`, `HTML_COMMENT`, `CHECKBOX`, `CODE_MARK`, `INLINE_MAX`, `isSkippedLine`, `plainText`,
  `createCodeBlockTracker`), since each mod installs on its own: change both. `tests/mods.test.js` compares them.
- `topics` parses the `## Pendências` format in `hooks/parse.ts`: keep it in sync with `docs/mods/topics.md`. In the
  code, `Actions` is the whole list; in the docs and the instruction, an action is what one item asks.
- `worktree` only adds an instruction to the system prompt; its tests check that the text is there, not that Claude
  follows it.

### Skills (`mods/datalogix/skills/`)

- `commit`, `pr`, `issue`, `ci` and `design` have no `disable-model-invocation`, so Claude loads them from plain
  requests; their `description` says when (and, except `design`, that they never run on Claude's own initiative).
  `review`, `sweep` and `release` keep it: they are long, touch several repositories or publish a version.
- Skills are invoked as `/datalogix:<name>`; refer to them by that full name. Each folder with a `SKILL.md` is a skill,
  with no registry. Supporting files are found from `${CLAUDE_SKILL_DIR}`. Every skill previews and waits for
  confirmation before acting.
- Skills follow parts of each other by step number or item name instead of invoking them, so renumbering a step or
  renaming an item breaks the other skill:
  - pr creates an issue by following `../issue/SKILL.md` from its step 2;
  - pr, commit and release take the language from the issue skill's "Idioma" item (step 2);
  - review makes commits by following `../commit/SKILL.md` from its step 2;
  - pr and review follow the commit skill's step 1 ("Branch com data", "Formato");
  - sweep follows the commit skill's steps 3 and 5 and "Listas de arquivos", and the pr skill's steps 5 and 7.

  `tests/skills.test.js` pins most of these, and compares the text the skills keep in copies, since each is read
  alone.
- Previews and questions end with a `## Pendências` list in the format `topics` parses (`mods/topics/hooks/parse.ts`);
  `/datalogix:review` uses it for its reports only when `topics` is active (its `SKILL.md` section 7). Keep them in
  sync: `tests/skills.test.js` runs every item written in a code span through `parseActions`.
- Language and commit format come from the `- Issues and pull requests:` and `- Commits:` lines of the target
  project's `CLAUDE.md` (the latter also read by `core:conventions`), or the `language` input of its workflows. They
  are never guessed from the commit history: when undefined, the skills ask and write the line only if the user leaves
  it checked, the only write they make to that `CLAUDE.md` besides design's `## Design`.
- `/datalogix:review`: section numbers in `SKILL.md` stay as they are, since other files cite them; the language,
  commit format and `/init` items stay in `SKILL.md`, not in `profile.md`, since the tests pin them. Each step runs in
  the `datalogix:reviewer` agent (no edit tools), but Bash can still write, so the `git status` check after it stays.
  `templates/LICENSE` must stay identical to the root `LICENSE` (`tests/license.test.js`). Progress lives in
  `~/.claude/reviews/`, one file per repository, shared by its worktrees.
- Several rules follow the latest version of `datalogix/workflows`: its highest `v<N>` branch or tag, not the default
  branch or the latest release, which can be older. Check it before changing them:
  - `/datalogix:review`: the reusable workflows for CI, scripts, Pint/ESLint/Prettier, Pest/Vitest and Testbench, the
    JS stack (`node-app-tests.yml`, `node-package-tests.yml`, `docs/js/`) and the Vercel and Netlify deploys
    (`docs/deploy.md`);
  - `/datalogix:issue`: the `claude`/`claude-plan` labels (inputs of `.github/workflows/claude.yml`) and the `rollback`
    label (`.github/workflows/project.yml` and `deploy.yml`), created with the colors and descriptions of
    `cli/kinds/project/state.js`, the `task` label (`docs/task-manager.md`; its color and description are the skill's
    own), and the issue forms (`examples/issue-templates/`);
  - `/datalogix:issue`, `/datalogix:pr` and `/datalogix:commit`: Portuguese as the suggested language, with the
    Conventional Commits type in English and the `- Commits:` line that overrides it
    (`plugins/core/skills/conventions/SKILL.md`), and the `language` input of `.github/workflows/claude.yml` and
    `release-pr.yml`;
  - `/datalogix:ci`: the checks it fixes and leaves alone follow `plugins/ci/commands/fix-ci.md`, the stack's
    `plugins/<stack>/skills/commands/SKILL.md` and `.github/workflows/claude-fix-ci.yml`, plus the `build` script,
    which those do not run (for JS projects' own CI);
  - `/datalogix:pr`: the pull request sections and title rules of `plugins/core/skills/conventions/SKILL.md`, and
    the `no-review` label (`cli/kinds/project/state.js`, `.github/workflows/claude-review.yml`);
  - `/datalogix:release`: the version rules and the notes' groups of `.github/actions/package-release/release.sh`
    (`docs/releases.md`), and the `package-release.yml` call it stops on.

## Conventions

- Prettier skips `*.md` on purpose, because reflowing changes the meaning of the skill's lists. Wrap skill Markdown by
  hand at about 72 columns and match the surrounding style.
- `.editorconfig` (from `datalogix/workflows`): UTF-8, LF, 2-space indent, final newline; `*.md` keeps trailing
  whitespace.
- Code, comments, README and `docs/` are in English. Skill content and mod UI strings are in Portuguese.
- JS is ESM with JSDoc types (`// @ts-check` style), and mods are TypeScript. Prettier settings: no semicolons, single
  quotes, width 120.
- Don't keep copies of these skills in a project's `.claude/skills/` or `.claude/commands/`: they would show up next to
  `/datalogix:<name>` and drift from it.
- Issues and pull requests: English
- Commits: Conventional Commits
