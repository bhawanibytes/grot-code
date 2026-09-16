# Working in the Grot Code codebase

Start with [AGENTS.md](../AGENTS.md) for project rules and the
[v0.2.0 specification](releases/v0.2.0.md) for planned workspace changes.
Preserve the [conversation checks](releases/v0.1.0.md).
This guide covers the current v0.1.x implementation. Read the
[architecture](ARCHITECTURE.md) for dependency direction and the
[roadmap](ROADMAP.md) for work planned after chat.

## Run it without a key

Use Node.js 24 or later and pnpm. From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm build
node dist/index.js --version
pnpm test
```

The test suite uses fake streams and mocked HTTP responses. For interactive
development, `pnpm dev` builds the CLI and loads the optional local `.env`.
See the [README](../README.md) for provider setup. Sending a real prompt
shares it and the completed conversation with the selected provider.

## Directory map

| Location | Responsibility |
| --- | --- |
| [src/index.ts](../src/index.ts) | Read startup options, connect dependencies, restore a saved choice and start the CLI. |
| [src/configs/](../src/configs/) | Validate credentials in `env.ts` and selections in `model.ts`. Resolve flags in `options.ts` and store only the provider and model in `preferences.ts`. |
| [src/cli/](../src/cli/) | `run.ts` switches between picker and chat. `chat.ts` routes input. `turn.ts` manages one reply and Ctrl+C. |
| [cli/commands/](../src/cli/commands/) | Define help and suggestions in `registry.ts`, handle local commands in `handler.ts` and complete typed prefixes in `suggestions.ts`. |
| [cli/picker/](../src/cli/picker/) | Choose a provider and model, filter the list and move the highlighted row. |
| [cli/terminal/](../src/cli/terminal/) | Own readline input, raw keyboard mode, the loading indicator and terminal styles. |
| [cli/render/](../src/cli/render/) | Display the welcome screen, menus, model info and token counts. `markdown/` formats streaming replies and code blocks. |
| [src/modules/session/](../src/modules/session/) | Hold the active selection and agent. Connect, switch, clear or replace the current conversation. |
| [src/modules/agent/](../src/modules/agent/) | Define the model stream contract, collect chunks, handle cancellation and keep completed exchanges. |
| [src/modules/workspace/](../src/modules/workspace/) | Capture the launch directory, enforce access rules and report checked operations. |
| [src/modules/tools/](../src/modules/tools/) | Define read-only tools, validate inputs and map unavailable results to a safe response. |
| [src/lib/ai/](../src/lib/ai/) | Construct provider clients, translate SDK events and validate reported IDs. Use `workspace.ts` to register tools for opted-in turns. |
| [src/errors/](../src/errors/) | Convert configuration and provider failures into safe diagnostics. |
| [scripts/](../scripts/) | Extract model suggestions from installed SDK types at build time. |
| [tests/](../tests/) | Group offline tests by behavior. Keep reusable fake models, terminal helpers and launch fixtures in `helpers/`. |

The build creates `.generated/models.json`, `dist/` and, for tests,
`.test-dist/`. Edit the inputs and rebuild. The catalog is a list of
suggestions from the installed SDKs. It cannot confirm account access,
pricing or availability.

## Trace a request

Start at [main](../src/index.ts). It passes two named functions,
`connectModel` and `rememberModel`, to `createSession`. The first creates a
stream adapter for the chosen provider. The second saves the selection.
Tests can supply replacements for either function.

### A prompt

1. [runCli](../src/cli/run.ts) opens [chat](../src/cli/chat.ts). With a
   model selected, an ordinary line goes to [runTurn](../src/cli/turn.ts).
2. `runTurn` creates an abort controller and passes a text callback to
   [sendPrompt](../src/modules/agent/agent.ts). The agent sends completed
   history plus the new prompt to the injected model.
3. [streamReply](../src/modules/agent/stream.ts) forwards text to the callback
   and collects the original reply, usage and reported model ID. Interactive
   Markdown formatting happens in the CLI. Piped output gets the original text.
4. A completed turn returns a new agent with both messages. Cancellation or
   failure returns the previous agent. `withAgent` updates the session.
   The turn removes its listeners and chat restores the prompt.

### A model change

Typing `/model <provider> <id>` and selecting a model in the picker both call
[chooseModel](../src/cli/commands/handler.ts). It passes the choice to
[switchModel](../src/modules/session/selection.ts) and the typed result to
[selectionMessage](../src/cli/render/model-info.ts).

| Result | State after the command |
| --- | --- |
| `selected` | A new conversation starts with empty history. |
| `unchanged` | The existing agent and history stay active. Saving the preference is retried. |
| `failed` | The previous session stays active. The CLI shows a safe reason. |

If a preference write fails, the model still works for this session. The
CLI uses `saved` to show a warning. Startup uses `startConversation` directly
so a one-off flag or environment value does not replace a saved preference.

## Keep changes easy to follow

- Write named functions with explicit inputs. Use readonly state and return
  the next value. For example, [clearHistory](../src/modules/session/session.ts)
  creates an empty agent for the current model and leaves prior snapshots intact.
- Pass operations with side effects into the code that needs them. Keep
  terminal access in the CLI, provider calls in the adapter and preference
  writes in configuration. The agent and session never import the CLI or SDK.
- Return a discriminated union when outcomes require different data.
  Narrow on `status` before reading success or failure fields. Keep terminal
  wording in the renderer. Never log raw provider responses or credentials.
- Keep a helper near its caller until it has a distinct responsibility.
  Share a function once the callers need the same behavior. For example,
  command suggestions and the picker share [navigation](../src/cli/picker/navigation.ts).

### TypeScript control flow

Use a guard when a function has no result for an input. Return the useful
value directly on the normal path. For example, the provider error handler
looks up known network codes and lets `Map.get` handle a missing entry.

```ts
function networkMessage(error: object) {
    if (!("code" in error) || typeof error.code !== "string") return
    return networkMessages.get(error.code)
}
```

- In a function that only performs an action, let execution reach the end.
  Use a bare `return` when it skips work.
- When some paths return a value, [TypeScript](../tsconfig.json) checks
  every path with `noImplicitReturns`. A bare `return` can be necessary in
  a `catch` or a non-exhaustive `switch` even when the result type includes
  `undefined`. Keep exhaustive switches on discriminated unions explicit.
- Keep meaningful uses of `undefined`. For example, a missing token count
  differs from zero. Preserve `return await` when a surrounding `catch`
  must handle a rejection or `finally` must wait before releasing resources.
- Run `pnpm lint` and `pnpm typecheck` together. Biome's
  `noUselessUndefined` catches redundant values. Avoid applying
  `noUselessReturn` automatically because it can remove exits required by
  the compiler in a final `catch` block.

### Imports

Use a short relative path within a directory and `@/` for imports across
areas or from tests into source. Import directly from the defining file.
For example, [agent.ts](../src/modules/agent/agent.ts) uses

```ts
import { failureReason } from "@/errors/provider"
import { streamReply } from "./stream"
import type { Agent, Message, StreamModel, TurnOutcome } from "./types"
```

Omit code extensions, including on type imports and re-exports. Keep the
extension and import attribute for JSON. [tsconfig.json](../tsconfig.json)
maps `@/*` to `src/*`. esbuild resolves it for the CLI and the tests.
Node runs [model-catalog.ts](../scripts/model-catalog.ts) directly, so keep
that script independent of the alias.

## Where to make common changes

**Add a slash command.** Register the name and description in
[registry.ts](../src/cli/commands/registry.ts) so help and suggestions stay
in sync. Handle the command in [handler.ts](../src/cli/commands/handler.ts).
Only change the chat loop if the command needs to exit or hand the keyboard
to another screen. Test that the command never sends a prompt to the model.

**Add a provider.** Declare its SDK as a runtime dependency, add the
provider and credential name under `src/configs/`, and construct the client
in [provider.ts](../src/lib/ai/provider.ts). Add its model parameter type
to [model-types.ts](../scripts/model-types.ts) for the picker. Use a mock
request to check the chosen route and model ID. Update `.env.example` with
an empty setting and document setup in the README.

## Find the right test

| Change | Start here |
| --- | --- |
| Turn history, partial replies, cancellation | [tests/agent/](../tests/agent/) and [interactive-turn.test.mjs](../tests/cli/interactive-turn.test.mjs) |
| Model switching, clearing or failed connections | [tests/session/](../tests/session/) and [model-info.test.mjs](../tests/cli/model-info.test.mjs) |
| Slash commands, picker, terminal output | [tests/cli/](../tests/cli/) |
| Startup, keys and saved preferences | [tests/configs/](../tests/configs/) |
| Provider routing, SDK events or safe failures | [tests/providers/](../tests/providers/) |
| Workspace paths, ignore rules, directory listings, numbered reads and literal search | [tests/workspace/](../tests/workspace/) |
| Workspace notice, path escaping and access events | [workspace.test.ts](../tests/cli/workspace.test.ts) and [activity.test.mjs](../tests/workspace/activity.test.mjs) |
| Tool arguments, schemas and messages sent back to the model | [tests/tools/](../tests/tools/) |

Write new tests in `*.test.ts` files using `node:test`. When changing a
`*.test.mjs` file, convert the whole file to TypeScript in the same change.
Keep shared helpers in `tests/helpers/` and use extensionless imports.
Migrate helpers as needed so the tests and fixtures pass `pnpm typecheck`
under the project's strict settings. Leave unrelated JavaScript tests alone.

`pnpm bundle:tests` bundles both formats during the migration. To run one
test file, rebuild its bundle first.

```sh
pnpm build
pnpm bundle:tests
node --test .test-dist/suites/tools/budget.test.js
```

Before handoff, run `pnpm lint` and `pnpm test`. The latter runs type
checking, builds the CLI and bundles the tests before running them. Update
this guide and [AGENTS.md](../AGENTS.md) when moving a responsibility or
changing a convention. Keep release-specific acceptance checks in the
release document.

## Workspace support in development

[createWorkspace](../src/modules/workspace/root.ts) takes a launch directory.
It resolves any launch alias once and records the directory's device and inode.
Pass the resulting workspace to [resolveWorkspacePath](../src/modules/workspace/paths.ts).
Use `.` for the root and forward slashes for nested paths. The resolver rejects
backslashes, colons, NULs and line breaks.

Each lookup checks the root's identity and inspects every component below it
without following symlinks. A successful lookup returns a relative path and
its kind. Missing, inaccessible and rejected paths return `undefined`.
This result describes a point in time. Use `readWorkspaceFile(workspace, path)`
for contents. It repeats the policy checks and returns `{ path, text }` or
`undefined`. An empty file returns an empty string in `text`.

Both entry points apply the [workspace exclusions](../src/configs/workspace.ts)
to every path component before checking project rules. The `ignore` package
matches Git-style patterns and negation. [ignore.ts](../src/modules/workspace/ignore.ts)
scopes nested patterns to their directory and checks parents before descending.
A missing `.gitignore` adds no rules. An unsafe or unreadable one blocks its
subtree. Ignore files stay local and cannot be returned as source text.

[text.ts](../src/modules/workspace/text.ts) is internal to the workspace module.
It checks file identity around opening and reading, limits reads to the
original size up to 256 KiB, and rejects invalid UTF-8 and binary control
bytes. It does not evaluate access policy. Use
[listFiles](../src/modules/workspace/list-files.ts) for directory listings,
`readFile` for numbered excerpts and `searchFiles` for literal search.

### Reading a range

[readFile](../src/modules/workspace/read-file.ts) validates line numbers
before accessing the workspace. Both bounds are one-based and inclusive.
Omit the range to start at line 1 and read up to the response limits.

```ts
const page = await readFile(workspace, "src/index.ts", { startLine: 10, endLine: 25 })
```

An invalid range or unavailable file returns `undefined`. An empty file or
a range past the end returns an empty `lines` array with both bounds set to
`null`. Each returned line has its original `number` and `text`. Use
`page.nextLine` on a truncated page to continue within the original range.
Keep the original `endLine` when requesting another page.

[read-result.ts](../src/modules/workspace/read-result.ts) counts the entire
JSON result, including metadata and escaping. It returns whole lines when
possible. If the first line alone is too long, `partial: true` marks its
prefix. A subsequent read starts on the following line, so the omitted
suffix is unavailable through the line-range API.

### Searching a directory

[searchFiles](../src/modules/workspace/search-files.ts) takes a nonempty,
case-sensitive literal query. Omit the directory to search from the root.
An invalid query or unavailable starting directory returns `undefined`.

```ts
const result = await searchFiles(workspace, "createSession", "src")
```

Search visits directories breadth-first and sorts names within each directory.
It returns one `{ path, line, excerpt }` per matching line. The path is relative
to the workspace root and line numbers start at 1. Excerpts show up to 160
Unicode code points around the first occurrence. Use `readFile` for more context.

Check `result.truncated` before interpreting an empty `matches` array. If a
limit stopped the search, try a narrower directory. Search shares one scan
and input budget across all directories. It uses the checked directory reader
directly so the 100-entry display limit on `listFiles` cannot hide later hits.

### Finding a file by path

Use [findFiles](../src/modules/workspace/find-files.ts) when you know part
of a filename or path. The SDK tool accepts a required `query` and an
optional `directory`, using the same strict schema as `searchFiles`.

```ts
const result = await findFiles(workspace, "env", "src")
// A sample project with one matching file returns
// { matches: ["src/configs/env.ts"], truncated: false }
```

The query is a case-sensitive literal substring of the full relative path.
Omitting the directory starts at the workspace root. A missing or blocked
directory returns `undefined`. Check `truncated` before ruling out a path.
Use `readFile` to verify a definition and get line numbers.

Both searches use [searchTree](../src/modules/workspace/search-tree.ts)
for traversal and limits. Filename discovery filters candidates before
opening them. It still reads matching files locally to exclude unsupported
text and binary files. The results contain no file contents.

### Trace a workspace request offline

The CLI defaults to chat. To follow a tool call offline, start with
[runWorkspaceTurn](../tests/helpers/tool-model.ts). It runs the SDK's
`streamText` against a scripted model and records each provider request.

1. [workspaceOptions](../src/lib/ai/workspace.ts) registers the four tools
   and supplies instructions about untrusted text, citations and partial results.
2. [createWorkspaceTools](../src/modules/tools/workspace.ts) binds each
   operation to the supplied workspace. The [contracts](../src/modules/tools/contract.ts)
   validate direct calls too. Reuse the [Zod schemas](../src/modules/workspace/inputs.ts)
   for ranges and queries. Keep filesystem policy in `src/modules/workspace/`.
3. The SDK passes successful results to the next request as JSON. Missing,
   blocked and unreadable targets all return `{ error: "unavailable" }`.
   The adapter replaces SDK error details with a generic message before
   the next request because validation errors can include rejected input.

Run `pnpm bundle:tests` and then `node --test .test-dist/suites/tools/*.test.js`
to check the contracts and recorded requests. The test harness and CLI share
the same [turn budget](../src/modules/tools/budget.ts). Each prompt gets a
fresh budget. The SDK skips execution on invalid input, so `repairToolCall`
counts rejected requests and declines to repair them.

Before each model request, `prepareStep` uses the remaining tool count from
that budget to build the [workspace instructions](../src/modules/tools/instructions.ts).
For code questions, read a known path directly. Use `findFiles` for path
fragments and `searchFiles` for text in a file. The
[discovery walkthrough](../tests/cli/find-files.test.ts) checks that the
provider receives candidate paths first and numbered text only after a read.
The model can still request several tools at once. Count each call separately.
When filename discovery misses, try a literal content search. With one call
left, read a likely source path or use `searchFiles` to get numbered lines
if no path is known. At zero, the adapter disables tools and requests a final answer.

After a read returns numbered lines, the guidance asks for an answer unless
specific evidence is missing. A lookup with identical validated arguments
to the same tool returns `duplicate-call` and spends a slot. The budget
records arguments before execution so parallel calls cannot duplicate work.
The next prompt gets a fresh record.

The [workspace reply adapter](../src/lib/ai/workspace-reply.ts) can recover
from a normal stop with empty text or trailing `<tool_call>` markup. After
at least one successful tool operation, it can spend one remaining model
request on an answer with no tools. The SDK's `request.messages` contains
the sanitized input to the last step. Reuse it without adding the failed
response. Include both attempts in token usage. Only the completed answer
enters history. Keep fenced tool examples in ordinary replies.

When tools are disabled, [answerMessages](../src/lib/ai/workspace.ts) adds
a short user-role instruction after the last tool result. This tells the
model to answer the latest question using the available evidence. The text
is fixed and contains no file data. Keep this instruction out of the
conversation history. A retry may already have it in `request.messages`,
so append it only when the last message is a tool result.

The [recovery tests](../tests/tools/answer-recovery.test.ts) cover missing
text and the request limit. An HTTP error, cancellation or an actual tool
request after tools are disabled must never trigger this retry. Preserve
provider errors such as HTTP 429 even on the last request.

The budget counts reserved calls, including denied and invalid ones.
Subtracting successful results gives the number of unsuccessful calls.
An empty or truncated search result still counts as a successful operation.
Requests rejected after all slots are taken cannot spend another slot.

To compare exploration strategies, run `pnpm bundle:tests` followed by
`node --test .test-dist/suites/tools/exploration.test.js`. The
[offline comparison](../tests/tools/exploration.test.ts) records the provider
requests and counts file events separately from tool calls. Check the
[budget results](releases/v0.2.0.md#exploration-budget) before changing the limits.

### Check the compiled CLI offline

Use [workspaceSession](../tests/helpers/workspace-session.ts) with a temporary
project and synthetic prompts. Pass one scripted reply per model request.
A string ends a turn and an object with `name` and `args` requests a tool.
The helper compares the project tree, file bytes and symlink targets before
and after the session.

The [Google test adapter](../tests/helpers/offline-google.ts) replaces
`fetch` in the child process. It records request bodies and the number of
bytes already written to stderr in the temporary config directory. The
[session helper](../tests/helpers/google-session.ts) reads that log so tests
can check tool results independently of the scripted answer. Use synthetic
data only. The test runner removes the temporary directory after the test.

### Workspace disclosure and activity

The entry point calls [openWorkspace](../src/cli/workspace.ts) only for
`--workspace`. It writes the canonical root and sharing notice to stderr,
then returns a workspace with two callbacks. `onActivity` reports individual
file and directory accesses. `onUsage` reports tool calls, unsuccessful calls
and model requests on stderr before each completed answer. One search can
produce many activity lines, and a rejected call can produce none.

Model changes in the same session reuse that workspace.
The [startup test](../tests/cli/workspace-startup.test.ts)
launches the compiled CLI with a mocked provider and verifies that a second
launch restores the selected model without granting workspace access.

| Event | When it appears |
| --- | --- |
| `list` | A directory scan passes its final checks, including during recursive search. |
| `inspect` | Directory listing or path discovery checks a candidate file for valid text. |
| `search` | Search reads an allowed text file, even when the query has no hits. |
| `read` | A direct read accepts a file, including when the requested range is empty. |

Each event carries only the action and normalized relative path. Keep these
events separate from model text and tool results. The [renderer](../src/cli/render/workspace.ts)
quotes paths and escapes terminal controls. Leave blocked paths, local
ignore files, search queries and source text out of the trace.

[createTerminal](../src/cli/terminal/terminal.ts) enables
[grouped activity](../src/cli/terminal/workspace-progress.ts) for workspace
sessions when stdin, stdout and stderr are terminals. Redirecting any stream
keeps the original trace with one event per line.

[createActivityGroups](../src/cli/render/workspace-group.ts) holds at most
one row of quoted filenames. A change of action or directory starts a new
group. Listings and direct reads always show the full relative path.
The spinner flushes pending names before redrawing. On completion, failure
or Ctrl+C, it flushes the last row and resets the heading for the next turn.
