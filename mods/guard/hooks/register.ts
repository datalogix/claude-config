import type { Register } from 'claude-code'
import { blockedDeletion, branchDeletion, checkCommand, protectedPush, pushesOf, why, type Pull } from './guard'

export const register: Register = (on) => {
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const reason = checkCommand(e.command)
    if (reason === undefined) return next(e)
    // A remote branch that is the head of a merged pull request may be deleted; anything else, or a failed lookup, stays blocked.
    const deletion = branchDeletion(e.command)
    if (deletion === undefined) return { deny: reason }
    let blocked: string | undefined
    try {
      const cwd = await $.session.cwd()
      const dir = deletion.dir === undefined ? [] : ['-C', deletion.dir]
      const url = await $.process.run(['git', ...dir, 'remote', 'get-url', deletion.remote], { cwd, timeoutMs: 15000 })
      if (url.exitCode !== 0) return { deny: reason }
      const repo = url.stdout.trim()
      blocked = await blockedDeletion(deletion, async (branch) => {
        const ref = `refs/heads/${branch}`
        const remote = await $.process.run(['git', ...dir, 'ls-remote', '--heads', deletion.remote, ref], {
          cwd,
          timeoutMs: 15000,
        })
        if (remote.exitCode !== 0) return undefined
        const line = remote.stdout.split('\n').find((line) => line.endsWith(`\t${ref}`))
        const argv = ['gh', 'pr', 'list', '--repo', repo, '--head', branch, '--state', 'all']
        const listed = await $.process.run([...argv, '--json', 'state,headRefOid'], { cwd, timeoutMs: 15000 })
        if (listed.exitCode !== 0) return undefined
        return { tip: line?.split('\t')[0], pulls: JSON.parse(listed.stdout) as Pull[] }
      })
    } catch {
      // No way to look the pull request up (the test engine has no $.process): keep the block.
      return { deny: reason }
    }
    return blocked === undefined ? next(e) : { deny: why(`git push com --delete: ${blocked}`) }
  }).catch(($, e, next) =>
    // A guard that fails would let the command run: refuse it instead, unless it already ran.
    next.called
      ? next(e)
      : {
          deny: 'guard: falhou ao analisar o comando e o bloqueou. O usuário pode rodá-lo ele mesmo com `!` no prompt.',
        },
  )

  // A push to main or master asks the user, even in bypassPermissions; a push of another branch keeps the verdict.
  on('tool.check', { tool: 'Bash' }, async ($, e, next) => {
    const verdict = await next(e)
    const command = (e.input as { command?: unknown }).command
    if (verdict.decision === 'deny' || typeof command !== 'string' || pushesOf(command).length === 0) return verdict
    const branchOf = async (dir: string | undefined) => {
      const argv = ['git', ...(dir === undefined ? [] : ['-C', dir]), 'branch', '--show-current']
      const ran = await $.process.run(argv, { cwd: await $.session.cwd(), timeoutMs: 5000 })
      return ran.exitCode === 0 ? ran.stdout.trim() || undefined : undefined
    }
    const reason = await protectedPush(command, branchOf)
    return reason === undefined ? verdict : { decision: 'ask' as const, reason: `guard: ${reason}` }
  }).catch(() => ({ decision: 'ask' as const, reason: 'guard: falhou ao conferir o destino do git push' }))
}
