import type { Register, EngineInterface } from 'claude-code'

const TOOL = 'compact_context'

const DESCRIPTION = [
  "Compact this session's context (the same as the user typing /compact), then continue the task.",
  'Use it at a natural boundary when the context is large and the details so far are no longer needed:',
  'a sub-task is finished, a long investigation has reached its conclusion, or a lot of tool output is stale.',
  'Do not use it in the middle of an edit or while a background job you must watch is running.',
  'Before calling it, write anything you will need afterwards (current goal, decisions, next steps, branch,',
  'file paths) to a notes file, because the summary may lose detail.',
  'The compaction runs when your turn ends: this call ends the turn. A new turn then starts automatically.',
  'Main conversation only; a subagent cannot compact.',
].join(' ')

// Module state (a reload drops it, which only loses a request not yet run).
let pending: { focus: string } | undefined // asked for by the tool, turn still running
let ready: { focus: string } | undefined // turn ended, compact when idle
let busy = false

const msg = (err: unknown): string => (err instanceof Error ? err.message : String(err))

function continuePrompt(focus: string): string {
  return (
    'Your context was compacted at your request' +
    (focus ? ` (focus: ${focus})` : '') +
    '. Re-read any notes file you wrote before compacting, then continue the task.'
  )
}

// `$.session.compact` is refused in an SDK-hosted session (the desktop app): there
// compaction runs as a `/compact` command. So run the command, queued for idle.
async function tick($: EngineInterface): Promise<void> {
  if (!ready || busy) return
  busy = true
  const job = ready
  ready = undefined
  try {
    await $.command.run({ command: 'compact', args: job.focus })
    await $.prompt.submit({ text: continuePrompt(job.focus) })
  } catch (err) {
    $.ui.log(`self-compact: /compact command failed (${msg(err)}); submitting it as a prompt`)
    try {
      await $.prompt.submit({ text: `/compact ${job.focus}`.trim() })
      await $.prompt.submit({ text: continuePrompt(job.focus) })
    } catch (err2) {
      $.ui.toast(`self-compact: could not compact (${msg(err2)})`)
    }
  } finally {
    busy = false
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await $.tool.register({
      name: TOOL,
      description: DESCRIPTION,
      isDeferred: false,
      inputSchema: {
        type: 'object',
        properties: {
          focus: {
            type: 'string',
            description: 'What the summary must keep: the current goal, open decisions, files and next steps.',
          },
        },
      },
    })
    // Work that outlives a hook must be started here: a timer started from
    // turn.complete ends with that hook's dispatch.
    $.clock.every(1000, () => {
      void tick($)
    })
    return started
  })

  on('tool.run', { tool: 'mcp__self-compact__compact_context' }, ($, e) => {
    if (e.agentId) {
      return { deny: 'compact_context works only in the main conversation, not in a subagent.' }
    }
    const focus = typeof e.focus === 'string' ? e.focus : ''
    pending = { focus }
    return {
      result: 'Compaction queued: it runs when this turn ends, then a new turn starts.',
      isEnd: true,
    }
  }).catch(($, e, next) =>
    next.called ? next(e) : { deny: 'self-compact: queuing the compaction failed.' },
  )

  on('turn.complete', async ($, e, next) => {
    const answered = await next(e)
    if (!e.agentId && pending) {
      const job = pending
      pending = undefined
      if (e.isAborted) {
        $.ui.log('self-compact: turn was interrupted; compaction dropped')
      } else {
        ready = { focus: job.focus }
        $.ui.log('self-compact: turn ended; compaction queued')
      }
    }
    return answered
  })
}
