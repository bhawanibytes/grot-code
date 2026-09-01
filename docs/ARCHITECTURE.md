# Grot Code architecture

The conversation path describes the v0.1.x code. Workspace tools are opt-in
in the development build. Edits and commands are planned. See the [PRD](PRD.md) for
requirements, the [roadmap](ROADMAP.md) for release order and the
[development guide](DEVELOPMENT.md) for the source tree and test locations.

## System boundary

One Node.js process owns the terminal and session. The model
provider runs outside that process. A conversation sends prompts and history
to the configured provider. Workspace mode can also send selected file
contents. Explain this before enabling repository access.

```text
v0.1.x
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

## v0.1.x — Conversation path (FR-01, FR-02, FR-03, FR-04)

### Dependency direction

Each arrow means the code on the left can import the code on the right.
The diagram shows the main dependencies across directories.

```text
src/index.ts  →  cli, configs, modules/session, lib/ai, errors
cli           →  modules/session, modules/agent, configs/model
modules/session → modules/agent, configs/model, errors/config
modules/agent →  errors/provider
lib/ai        →  modules/agent/types (types only), configs, provider SDKs
configs       →  errors/config
```

During a request the agent calls a model, but the agent never imports an
SDK. It defines the [StreamModel contract](../src/modules/agent/types.ts).
The [adapter](../src/lib/ai/model.ts) implements that contract, translating
SDK events to text, usage and reported model IDs. The [entry point](../src/index.ts)
passes the connection and preference functions to the session. The same
agent can run against a fake stream in an offline test.

The CLI owns presentation. A [model switch](../src/modules/session/selection.ts)
returns a session and a status. The [renderer](../src/cli/render/model-info.ts)
turns that result into terminal text. Both the picker and the typed command
use this path. Configuration and provider errors go through the safe error
functions before reaching terminal output.

### Following the state through the code

- `createSession(connectModel, rememberModel)` stores the two functions supplied at startup.
- `startConversation(session, selection)` creates an agent with empty history.
- `sendPrompt(agent, prompt, signal, onText)` returns the next agent and the outcome.
  Only a completed reply creates a new history. Failed or cancelled turns return
  the same agent.
- `withAgent(session, agent)` puts the result into the session for the next prompt.
  The CLI keeps the latest session when switching between chat and the picker.

The terminal and provider adapters handle I/O. The menu follows the same
data flow. Each key goes through `updateMenu`, then the picker renders the result.

### One turn

1. Validate an explicit startup choice and its key before opening the prompt.
   A missing key for that choice produces a nonzero exit. With no explicit
   choice, try the saved model. If it is unavailable, leave selection open.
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

## Tool support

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

The [offline harness](../tests/helpers/tool-model.ts) supplies a fake model
and a temporary workspace to exercise the SDK. The import direction is

```text
lib/ai/workspace → modules/tools → modules/workspace → configs/workspace
```

The [adapter](../src/lib/ai/workspace.ts) owns SDK registration and filters
tool errors before the next model request. The [contracts](../src/modules/tools/workspace.ts)
bind validated arguments to local operations. Only the workspace module
decides which files the caller may access. The entry point supplies the
workspace to the provider adapter only after an explicit opt-in and disclosure.

The [CLI disclosure helper](../src/cli/workspace.ts) takes a workspace and
returns a copy with an activity callback. The workspace reports each checked
directory scan and accepted file read through that callback. The CLI formats
the events for stderr. This keeps the local access trace independent of the
model's response and covers searched files that produce no matches.

Each workspace prompt gets a new [budget](../src/modules/tools/budget.ts)
and an abort signal shared by the model and filesystem operations. The SDK
manages repeated steps. When the budget requires a final answer, the adapter
disables tools. It publishes only the final step's completed text, so
intermediate messages and raw results stay out of conversation history.

Follow the [v0.2.0 specification](releases/v0.2.0.md) for opt-in access,
disclosure and turn limits. Capture the canonical launch directory once.
Route listing, search and reading through a shared workspace module so each
applies the same rules. Keep that module independent of the AI SDK.

- Check containment and reject symlinks in any path component for v0.2.0.
  Skip ignored or sensitive files such as `.env`.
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
| v0.2.0 | Do the proposed limits allow the sample task to finish within budget? |
| v0.4.0 | What timeout and output allowance should apply to a command? |
