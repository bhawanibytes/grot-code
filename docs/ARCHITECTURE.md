# Grot Code architecture

This proposed design covers the [MVP requirements](PRD.md) through v0.4.0.
The [roadmap](ROADMAP.md) defines when each capability ships. Build only the
conversation path for v0.1.0.

## System boundary

One Node.js process owns the terminal, session, and local tools. The model
provider runs outside that process. A conversation sends prompts and history
to the configured provider. Later releases can also send selected file
contents and command output. Explain this before enabling repository access.

```text
v0.1.0
Terminal <-> CLI <-> Agent runtime <-> Vercel AI SDK <-> Model provider
                          |
v0.2.0 onward             +-- Tool request
                                |
                         Validate and authorize <-> CLI approval
                                |
                          Local operation
                                |
                         Bounded tool result -> Agent runtime
```

Start with one TypeScript package in strict mode. Use the AI SDK for model
interaction, Zod for runtime validation, and Node.js built-ins for terminal
I/O and tests. Keep session data in memory. Defer Eve, a server, and a
database until a requirement justifies them.

## v0.1.0 — Conversation path (FR-01, FR-02, FR-03, FR-04)

| Proposed module | Owns |
| --- | --- |
| `src/index.ts` | Load configuration, construct the model, start the CLI, and close resources on exit. |
| `src/configs/env.ts`, `src/configs/model.ts` | Validate credentials and validate the selected model ID. Return setup guidance without printing secret values. |
| `src/cli.ts`, `src/cli/chat.ts` | Switch between the picker and the chat prompt. Release the keyboard before switching. |
| `src/cli/session.ts` | Return a new session when the selection or agent changes. |
| `src/cli/handle-command.ts` | Handle local commands and return the session and a message for the CLI. |
| `src/cli/menu-view.ts`, `src/cli/navigation.ts` | Render menus and share arrow-key navigation between command suggestions and the model picker. |
| `src/cli/turn.ts` | Render streamed output and handle Ctrl+C during a reply. |
| `src/agent/provider.ts`, `src/agent/model.ts` | Create the selected provider and translate SDK events into text and model metadata. |
| `src/agent.ts` | Keep completed messages, request a streamed response, and report completion or failure. |

The CLI passes input and an abort signal to the agent. The agent emits
text chunks and a terminal outcome. It never reads from stdin or writes to
stdout. Pass the model into the agent so tests can substitute a fake stream.

### Following the state through the code

- `createSession(connectModel)` stores the named function that connects to a provider.
- `startConversation(session, selection)` creates an agent with empty history.
- `sendPrompt(agent, prompt, signal, onText)` returns the next agent and the outcome.
  Only a completed reply creates a new history. Failed or cancelled turns return
  the same agent.
- `withAgent(session, agent)` puts the result into the session for the next prompt.
  The CLI keeps the latest session when switching between chat and the picker.

The terminal and provider adapters handle I/O. The menu follows the same
data flow. Each key goes through `updateMenu`, then the picker renders the result.

### One turn

1. Validate configuration before opening the prompt. If configuration is
   missing, name the missing setting and exit with a nonzero status.
2. Handle `/help`, `/clear`, and `/exit` locally. Clearing removes history.
   Exiting closes the terminal and discards the session.
3. For ordinary input, create a fresh abort controller. Send the completed
   history and current prompt to the SDK. Allow one active turn at a time.
4. Render chunks as they arrive. Buffer the reply until the stream finishes.
   On success, append the user message and reply together to history.
5. On Ctrl+C, abort the active request. On cancellation or stream failure,
   label the partial output, discard the incomplete turn, and preserve prior
   history. Ignore late chunks from the interrupted request.
6. Release the turn's listeners and restore the prompt exactly once.

Use a discriminated union for turn outcomes (`completed`, `cancelled`, or
`failed`). Handle all variants explicitly. Treat external data as unknown
until validated and keep raw provider errors out of terminal output.

## Adding tools

From v0.2.0, let the SDK manage repeated model calls. Register only tools
available in the current release. Each tool validates its arguments and
checks application policy before execution. The runtime limits steps per
request and returns control to the prompt when the limit is reached.

Files, command output, and model text are untrusted input. Only a response
to an active CLI approval prompt can authorize an edit or command. Missing
input, cancellation, or refusal leaves the proposed action unexecuted.
Keep approval prompts visually separate from generated output and escape
terminal control characters in untrusted text.

### v0.2.0 — Read-only workspace (FR-05, FR-06)

Capture the canonical launch directory once. Route listing, search, and
reading through a shared workspace module so each applies the same rules.

- Resolve paths and symlink targets before checking containment. Reject
  paths outside the root and skip ignored or sensitive files such as `.env`.
- Bound file reads and search results. Mark truncated results so the model
  can request a smaller range.
- Show accessed paths and return workspace-relative paths with results
  so answers can cite their sources.

### v0.3.0 — Reviewed edits (FR-07, FR-08, FR-09)

Build a proposal from a validated path, original contents or expected
absence, and proposed contents. For new files, validate the existing parent
directory. Reject ambiguous replacements before showing a diff.

Approval applies to one proposal. Recheck the path and original state
immediately before writing. If either changed, stop and generate a fresh
diff for review. Create new files exclusively to avoid replacing existing
files.

Keep the before and after states of the last successful edit in memory.
Undo only when the current file still matches the recorded result. Undoing
a creation removes that file. Refuse undo on conflict. Cancelling a turn
does not reverse completed edits, so report them even after interruption.

### v0.4.0 — Commands and verification (FR-10, FR-11, FR-12)

Show the exact command and working directory for each invocation. Run the
approved invocation once. Stream output to the terminal and retain a bounded
excerpt for the model. On cancellation or timeout, request termination and
report whether the process actually stopped.

A local command runs with the developer's OS permissions and can affect
files outside the workspace. File tool restrictions do not sandbox it.
Undo covers tool edits only. Report command side effects as unknown unless
independently observed.

Record applied edits and command outcomes separately from the conversation.
Use those records for the final summary, including checks that failed, were
skipped, timed out, or were interrupted. A zero exit code confirms only that
the invoked command succeeded.

## Verification and open decisions

Use `node:test` with fake model streams for follow-ups, cancellation, and
recovery. Add temporary workspace fixtures for path escapes, stale diffs,
and undo conflicts. Use controlled subprocesses to test refusal, output
limits, exit codes, and termination. The default suite needs no API key.

| Decide before | Open question |
| --- | --- |
| v0.1.0 | Which model, credential setup, and operating systems will the first release support? |
| v0.2.0 | What file, output, and step limits keep exploration useful and bounded? |
| v0.4.0 | What timeout and output allowance should apply to a command? |
