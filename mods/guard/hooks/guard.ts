import { parseShell } from './shell'

/** Commands that print, search or send a file they are given. Copying one (cp, mv, ln) is allowed. */
const READERS = new Set([
  'cat', 'tac', 'less', 'more', 'head', 'tail', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'sed', 'awk', 'gawk', 'bat',
  'batcat', 'strings', 'xxd', 'od', 'hexdump', 'base64', 'nl', 'cut', 'sort', 'uniq', 'diff', 'jq', 'source', '.',
  'curl', 'wget', 'scp',
]) // prettier-ignore

/** Words that run the command after them, each with its options that take a value. */
const WRAPPERS: Record<string, string[]> = {
  sudo: ['-u', '-g', '-h', '-p', '-C', '-D', '-r', '-t', '-U'],
  doas: ['-u', '-C'],
  env: ['-u', '-C', '-S'],
  command: [],
  builtin: [],
  exec: ['-a'],
  nohup: [],
  time: [],
  nice: ['-n'],
  xargs: ['-I', '-n', '-P', '-L', '-d', '-E', '-s'],
  '!': [],
  '{': [],
  if: [],
  then: [],
  else: [],
  elif: [],
  do: [],
  while: [],
  until: [],
}
/** Readers whose first argument is a pattern or a script, not a file: `grep .env config/` searches for text. */
const PATTERN_FIRST = new Set(['grep', 'egrep', 'fgrep', 'rg', 'ag', 'sed', 'awk', 'gawk'])
const GREPS = new Set(['grep', 'egrep', 'fgrep'])
/** grep's quiet flags, alone or in a cluster such as `-qE` (not after `e` or `f`, whose value follows them). */
const QUIET = /^(--quiet|--silent|-[a-dg-zA-Z]*q[a-zA-Z]*)$/
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh'])
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/

const DESTRUCTIVE_ARTISAN = ['migrate:fresh', 'migrate:refresh', 'migrate:reset', 'migrate:rollback', 'db:wipe']
const ARTISAN_RUNNERS = /^(php[\d.]*|sail|herd)$/
/** git's options before the subcommand that take the next word as their value. */
const GIT_VALUED = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env'])
const PUSH_FLAGS = new Set(['--force', '--force-with-lease', '--force-if-includes', '--delete', '--mirror', '--prune'])
/** git push's options that take the next word as their value. */
const PUSH_VALUED = new Set(['-o', '--push-option', '--repo', '--receive-pack', '--exec'])

const HOME = String.raw`(?:~|\$HOME|\$\{HOME\}|/Users/[^/]+|/home/[^/]+|/root)`
const SECRET_PATHS = [
  /(^|\/)\.ssh(\/|$)/,
  /(^|\/)\.config\/gh\/hosts\.yml$/,
  new RegExp(`^${HOME}/\\.npmrc$`),
  /(^|\/)storage\/(.+\/)?[^/]*\.key$/,
]

const basename = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/** Whether a path names a secret file (a `.env*` glob included), but not an example of one. */
export const isSecretPath = (path: string): boolean => {
  const name = basename(path)
  if (name === '.env' || /^\.env[*?[]/.test(name)) return true
  if (name.startsWith('.env.')) return !/\.(example|dist|sample)$/.test(name)
  if (name === 'auth.json' || name.endsWith('.pem') || /^id_(rsa|ed25519)/.test(name)) return true
  return SECRET_PATHS.some((pattern) => pattern.test(path))
}

/** The paths a word may name: itself, an option's value after `=`, and a curl `@file`. */
const pathsOf = (word: string): string[] => {
  const value = word.includes('=') ? word.slice(word.indexOf('=') + 1) : word
  return [word, value, value.replace(/^@/, '')]
}

/** Drops leading assignments and wrappers such as sudo, so the words start at the command that runs. */
const unwrap = (words: string[]): string[] => {
  let i = 0
  for (let word = words[0]; word !== undefined; word = words[i]) {
    if (ASSIGNMENT.test(word)) {
      i++
      continue
    }
    const valued = WRAPPERS[basename(word)]
    if (!valued) break
    i++
    for (let option = words[i]; option !== undefined; option = words[i]) {
      if (!option.startsWith('-') && !(word === 'env' && ASSIGNMENT.test(option))) break
      i += valued.includes(option) ? 2 : 1
    }
  }
  return words.slice(i)
}

export const why = (what: string) =>
  `guard: bloqueado (${what}). Se for mesmo necessário, o usuário pode rodar o comando ele mesmo com \`!\` no prompt.`

const checkRead = (name: string, args: string[], inputs: string[]): string | undefined => {
  const pattern = PATTERN_FIRST.has(name) ? args.findIndex((w) => !w.startsWith('-')) : -1
  // A quiet grep prints nothing, only its exit code: `grep -q '^APP_KEY=$' .env` checks a value without showing it.
  const isQuiet = GREPS.has(name) && args.some((w) => QUIET.test(w))
  const files = READERS.has(name) && !isQuiet ? args.filter((_, i) => i !== pattern) : []
  const secret = inputs.find(isSecretPath) ?? files.flatMap(pathsOf).find(isSecretPath)
  return secret === undefined ? undefined : why(`lê o arquivo secreto ${secret}`)
}

const checkArtisan = (words: string[]): string | undefined => {
  const at = words.findIndex(
    (w, i) => basename(w) === 'artisan' && (i === 0 || ARTISAN_RUNNERS.test(basename(words[i - 1] ?? ''))),
  )
  if (at === -1) return undefined
  const sub = words.slice(at + 1).find((w) => !w.startsWith('-'))
  if (!sub?.includes(':')) return undefined
  // Artisan accepts any unambiguous abbreviation, such as `migrate:f` or `m:fresh`.
  const [space = '', name = ''] = sub.split(':')
  const match = DESTRUCTIVE_ARTISAN.find((command) => {
    const [s = '', n = ''] = command.split(':')
    return name !== '' && s.startsWith(space) && n.startsWith(name)
  })
  return match && why(`artisan ${match} apaga dados do banco`)
}

const checkGitPush = (words: string[]): string | undefined => {
  if (basename(words[0] ?? '') !== 'git') return undefined
  let i = 1
  for (let word = words[1]; word?.startsWith('-'); word = words[i]) i += GIT_VALUED.has(word) ? 2 : 1
  if (words[i] !== 'push') return undefined
  for (let j = i + 1, word = words[j]; word !== undefined; word = words[++j]) {
    if (PUSH_VALUED.has(word)) j++
    else if (PUSH_FLAGS.has(word.split('=')[0] ?? '') || /^-[a-zA-Z]*[fd]/.test(word))
      return why(`git push com ${word} reescreve ou apaga branches remotas`)
    else if (!word.startsWith('-') && /^[+:]/.test(word))
      return why(`git push de ${word} reescreve ou apaga uma branch remota`)
  }
  return undefined
}

/** Why a Bash command is blocked, or undefined when it may run. */
export const checkCommand = (source: string): string | undefined => {
  for (const { words: all, inputs } of parseShell(source)) {
    const words = unwrap(all)
    const name = basename(words[0] ?? '')
    const reason = checkRead(name, words.slice(1), inputs) ?? checkArtisan(words) ?? checkGitPush(words)
    if (reason) return reason
    // A shell anywhere in the words, so `docker compose exec app bash -c '...'` is read too.
    const shell = words.findIndex((w) => SHELLS.has(basename(w)))
    const flag = shell === -1 ? -1 : words.findIndex((w, i) => i > shell && /^-[a-z]*c[a-z]*$/.test(w))
    const script = flag === -1 ? undefined : words[flag + 1]
    const inner = script === undefined ? undefined : checkCommand(script)
    if (inner) return inner
    if (name === 'eval') {
      const inner = checkCommand(words.slice(1).join(' '))
      if (inner) return inner
    }
  }
  return undefined
}

/**
 * Where one `git push` goes: the `-C` folder, the refspecs after the remote, whether it pushes every branch or only
 * tags, and whether a `cd` came before it.
 */
export type Push = { dir?: string; refspecs: string[]; all: boolean; tags: boolean; moved: boolean }

/** The `git push` commands of a Bash command line, for the check that asks before a push to main or master. */
export const pushesOf = (source: string): Push[] => {
  const pushes: Push[] = []
  let moved = false
  for (const { words: all } of parseShell(source)) {
    const words = unwrap(all)
    const name = basename(words[0] ?? '')
    if (name === 'cd' || name === 'pushd') moved = true
    if (name !== 'git') continue
    let dir: string | undefined
    let i = 1
    for (let word = words[1]; word?.startsWith('-'); word = words[i]) {
      if (word === '-C') dir = words[i + 1]
      i += GIT_VALUED.has(word) ? 2 : 1
    }
    if (words[i] !== 'push') continue
    const positional: string[] = []
    let everything = false
    let tags = false
    for (let j = i + 1, word = words[j]; word !== undefined; word = words[++j]) {
      if (word === '--all' || word === '--mirror') everything = true
      else if (word === '--tags') tags = true
      else if (PUSH_VALUED.has(word)) j++
      else if (!word.startsWith('-')) positional.push(word)
    }
    pushes.push({ dir, refspecs: positional.slice(1), all: everything, tags, moved })
  }
  return pushes
}

const PROTECTED = new Set(['main', 'master'])

/** A `git push` that only deletes remote branches: the `-C` folder, the remote and the branches. */
export type Deletion = { dir?: string; remote: string; branches: string[] }

/**
 * The branches a command line deletes, when it is one `git push <remote> --delete <branch>...` (or `-d`) and nothing
 * else: no other command or flag, no refspec with `:` or `+`, and neither `main` nor `master`. Undefined otherwise.
 */
export const branchDeletion = (source: string): Deletion | undefined => {
  const commands = parseShell(source)
  if (commands.length !== 1 || commands[0]?.inputs.length) return undefined
  const words = commands[0]?.words ?? []
  if (basename(words[0] ?? '') !== 'git') return undefined
  let dir: string | undefined
  let i = 1
  for (let word = words[1]; word?.startsWith('-'); word = words[i]) {
    if (word !== '-C') return undefined
    dir = words[i + 1]
    i += 2
  }
  if (words[i] !== 'push') return undefined
  let deletes = false
  const positional: string[] = []
  for (const word of words.slice(i + 1)) {
    if (word === '--delete' || word === '-d') deletes = true
    else if (word.startsWith('-') || /[:+*$`\\]/.test(word) || word.startsWith('refs/')) return undefined
    else positional.push(word)
  }
  const [remote, ...branches] = positional
  if (!deletes || remote === undefined || branches.length === 0) return undefined
  if (branches.some((branch) => PROTECTED.has(branch))) return undefined
  return { dir, remote, branches }
}

/** A pull request whose head is the branch: its state and the last commit it had. */
export type Pull = { state: string; headRefOid: string }

/** What the remote has of a branch: its last commit (undefined when the branch is not there) and its pull requests. */
export type RemoteBranch = { tip?: string; pulls: Pull[] }

/**
 * What the remote has of a branch, read from the output of `git ls-remote --heads <remote> refs/heads/<branch>` and of
 * `gh pr list --head <branch> --json state,headRefOid`. Throws when the pull requests are not a JSON list.
 */
export const remoteBranchOf = (branch: string, lsRemote: string, pullsJson: string): RemoteBranch => {
  const ref = `refs/heads/${branch}`
  const tip = lsRemote
    .split('\n')
    .map((line) => line.trimEnd().split('\t'))
    .find(([, name]) => name === ref)?.[0]
  const pulls: unknown = JSON.parse(pullsJson)
  if (!Array.isArray(pulls)) throw new Error('gh pr list não devolveu uma lista')
  return { tip: tip || undefined, pulls: pulls as Pull[] }
}

/**
 * Why a branch deletion stays blocked, or undefined when every branch has no open pull request and its last commit on
 * the remote is the last one of a merged pull request, so deleting it loses nothing. `lookup` answers what the remote
 * has of a branch, or undefined when it cannot tell.
 */
export const blockedDeletion = async (
  deletion: Deletion,
  lookup: (branch: string) => Promise<RemoteBranch | undefined>,
): Promise<string | undefined> => {
  for (const branch of deletion.branches) {
    const found = await lookup(branch)
    if (found === undefined) return `não deu para conferir o pull request da branch ${branch}`
    if (found.pulls.some((pull) => pull.state === 'OPEN')) return `a branch ${branch} tem um pull request aberto`
    const merged = found.pulls.filter((pull) => pull.state === 'MERGED')
    if (merged.length === 0) return `a branch ${branch} não tem pull request mergeado`
    if (found.tip === undefined) return `a branch ${branch} não existe em ${deletion.remote}`
    if (!merged.some((pull) => pull.headRefOid === found.tip)) {
      return `a branch ${branch} tem commits que não entraram no pull request mergeado`
    }
  }
  return undefined
}

/**
 * Why a push needs the user's permission (it reaches main or master), or undefined. `branchOf` answers the current
 * branch of a `-C` folder (undefined for the session's), or undefined when it cannot tell.
 */
export const protectedPush = async (
  source: string,
  branchOf: (dir: string | undefined) => Promise<string | undefined>,
): Promise<string | undefined> => {
  for (const push of pushesOf(source)) {
    if (push.moved) return 'git push depois de mudar de pasta: não dá para saber a branch'
    if (push.all) return 'git push de todas as branches, inclusive a main'
    // Only tags: no branch moves.
    if (push.tags && push.refspecs.length === 0) continue
    const needsBranch = push.refspecs.length === 0 || push.refspecs.some((r) => /(^\+?|:)HEAD$/.test(r))
    const branch = needsBranch ? await branchOf(push.dir) : undefined
    if (push.refspecs.length === 0) {
      if (branch !== undefined && PROTECTED.has(branch)) return `git push da branch ${branch}`
      continue
    }
    for (const refspec of push.refspecs) {
      let target = refspec.replace(/^\+/, '').split(':').pop() ?? ''
      if (target === 'HEAD') target = branch ?? ''
      target = target.replace(/^refs\/heads\//, '')
      if (PROTECTED.has(target)) return `git push para a branch ${target}`
    }
  }
  return undefined
}
