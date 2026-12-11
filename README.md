# self-compact

A Claude Code mod that gives the agent a tool to compact its own context.

Claude Code compacts a conversation when you type `/compact` or when the context is nearly full, but the agent
itself cannot ask for it. This mod adds a tool, `compact_context`, that the agent can call at a natural boundary (a
sub-task finished, a long investigation concluded, a lot of stale tool output). Calling it:

1. ends the agent's turn,
2. runs `/compact` (with the agent's `focus` text as the summary instructions) once the session is idle,
3. then starts a new turn automatically, telling the agent its context was compacted so it can re-read its notes and
   carry on.

The tool works in the main conversation only; a subagent's call is refused. If the turn is interrupted before it
ends, the queued compaction is dropped.

## Install

At the prompt of a terminal session:

```
/plugin install self-compact --marketplace CasperClarke/claude-self-compact
```

From a shell:

```
claude plugin install self-compact --marketplace CasperClarke/claude-self-compact
```

Answer `y` to add the marketplace, then choose a scope (user scope makes it active in every session).

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with
`CasperClarke/claude-self-compact`, then Add plugin. A mod installed from a terminal at the user scope also loads in the
desktop app's sessions.

## Tips for the agent

The tool's description tells the agent to write anything it needs afterwards (goal, decisions, next steps, file
paths) to a notes file before calling it, since a summary can lose detail. You can reinforce this in your
`CLAUDE.md`, for example: "When the context is large and a sub-task is done, save notes and call `compact_context`."
