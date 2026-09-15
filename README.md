# Grot Code

Grot Code is a TypeScript coding assistant for the terminal. Paste an error,
ask what it means, and follow up while the conversation stays in memory.
Chat is the default. The development build also offers opt-in read-only
workspace access. Editing and shell commands are planned.

## Quick start

Use Node.js 24 or later and pnpm. Run these commands from the repository
root. The package is private and runs from source.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Type `/help` to explore the CLI. To start a conversation, set the API key
for your chosen provider before launching. You can copy `.env.example` to
`.env` if you don't already have one. Keep keys out of chat and Git.

The interactive startup screen shows the version, selected model and
shortcuts. For example, a session with a configured model starts like this.

```text
╭────  Grot Code v0.1.1
│  ─╮  google · gemini-3.8-flash
╰───╯  /model change model   /help commands   /exit quit

>
```

Use `/model info` to see the full model ID on a narrow terminal. To check
the version without starting a chat, run `node dist/index.js --version`
after building, or `grot -v` when the executable is on your path.

## Choose a provider and model

Run `pnpm dev` in a terminal. With no saved or configured model, Grot opens the picker
at startup. Type `/model` during a conversation to open it again.

1. Use ↑ and ↓ to highlight a provider, then press Enter.
2. Choose a model the same way. Optionally type to narrow the list and
   press Backspace to edit the filter.
3. Press Esc or Ctrl+C at either step to cancel without changing the session.

The build extracts model IDs from the installed AI SDK types. The picker
works offline. Suggestions do not guarantee account access or free usage.
For a model outside the list, use `/model <provider> <model-id>`.
Piped input keeps the text commands and never opens a menu.

Selecting the current provider and model keeps your conversation. Changing
either starts a fresh conversation. Use `/clear` to reset it explicitly.

All supported adapters are installed by `pnpm install`. Development startup
and builds type-check the SDK imports. Only the selected provider needs a key.

| Connection | Credential | Model ID format |
| --- | --- | --- |
| `gateway` | `AI_GATEWAY_API_KEY` | `publisher/model` |
| `google` (Gemini) | `GEMINI_API_KEY` | Native Google ID |
| `openai` (GPT) | `OPENAI_API_KEY` | Native OpenAI ID |
| `anthropic` (Claude) | `ANTHROPIC_API_KEY` | Native Anthropic ID |

Selecting a model configures a local client. The first prompt tests whether
the provider accepts that model for your key. Direct Google requests use
the Gemini API, which can expose different IDs from Vercel AI Gateway.
For a Google 404, check the [Google model list](https://ai.google.dev/api/models)
for a model supporting `generateContent` and use its ID without `models/`.
There is no automatic fallback.

### Remember the last selection

Choosing a model in the picker or with `/model <provider> <model-id>` saves
the provider and requested ID for future launches across projects. Grot
stores just these two fields in `~/.config/grot-code/model.json`, or
`$XDG_CONFIG_HOME/grot-code/model.json` when that directory is absolute.
Each launch starts with empty history. API keys stay in the environment.

Startup flags take priority over environment defaults, which take priority
over the saved choice. Launch overrides leave the saved choice unchanged.
A provider set on its own in `GROT_PROVIDER` must match the saved provider.
If the file is invalid or the saved provider lacks a key, the interactive
picker opens again. Use `/model` to change the choice or remove the file to
forget it. `/clear` only clears the conversation.

### Set a default model

Grot sends requests directly to your selected provider without checking
prices or account credits. Your provider may charge for usage.

To use the direct Google model verified during testing, add these settings
to your ignored `.env` alongside `GEMINI_API_KEY`.

```dotenv
GROT_PROVIDER=google
GROT_MODEL=gemini-3.5-flash-lite
```

Run `pnpm dev` to use the defaults. You can also select this model at launch
with `pnpm dev --provider google --model gemini-3.5-flash-lite` or during a
session with `/model google gemini-3.5-flash-lite`.

The development script loads the project’s `.env`. Exported values take
precedence. The compiled CLI uses the shell environment unless launched
with `node --env-file=.env dist/index.js`.

Each prompt and the current conversation go to the selected service.
Avoid pasting secrets. Clearing history cannot retract previously sent data.

## Explore a workspace (in development)

Run `pnpm build` in the Grot Code repository. With your provider key exported,
launch from the directory you want the model to explore. For example, to
explore Grot Code itself, run

```sh
node dist/index.js --workspace
```

For another project, change into that project and use the absolute path to
Grot Code's `dist/index.js`. Check the printed directory before sending a
prompt. Try “Where does this project validate input? Cite the file and line.”

**Privacy** — The selected provider may receive relative paths, search
matches and file excerpts. Grot skips symlinks, ignored files and common
credential files. Allowed source files can still contain secrets. Use a
directory whose contents you are comfortable sharing. The workspace stays
active if you switch providers in the same session.

The notice and access trace go to stderr. The model can list directories,
find files by name or path, search file contents and read numbered lines.
Both searches use case-sensitive literal text. Each prompt permits up to
four tool calls and five model requests. Workspace mode waits for a final
answer before displaying it. Press Ctrl+C to interrupt a turn.

If a model stops with an empty reply or an unexecuted tool call in its
text after a successful lookup, Grot can use one remaining request to
ask for an answer from the same results. Tools stay disabled for that
request. It counts toward the five-request limit and provider usage.

For example, ask “Find files with `env` in their path and show where
environment variables are validated.” The model can use `findFiles` to
discover candidate paths. Grot checks matching files locally and returns
only paths and truncation details. A separate `readFile` call gives the
model numbered source lines to cite.

In an interactive terminal, consecutive searches or inspections in the same
directory share a heading. The spinner shows recent activity. A session
that searches two files and reads one might show

```text
  Listed  "src/configs"
  Searched  "src/configs"
    "env.ts" · "model.ts"
  Read  "src/configs/env.ts"
  ✓ 2/4 tool calls · 3/5 model requests
```

Redirect stderr to keep one access event per line. Both formats preserve
repeated accesses and report usage before the completed answer. For example,
`[workspace] Tool calls 4/4 (2 unsuccessful) · Model requests 4/5` means
all four calls were used. Invalid requests and unavailable files can consume
calls without adding a path to the trace. Repeating the same tool with
the same arguments in one prompt also spends a call, but Grot skips the
duplicate filesystem access. One search can visit many files.

To return to ordinary chat, restart without `--workspace`. This also lets
you retry if the provider rejects tools. Grot never saves the opt-in.

## Try a conversation

Ask “Why might a TypeScript function return undefined?” Then ask “Can you
show me an example?” to check that the second answer uses earlier context.

In an interactive terminal, type `/` to see commands. Keep typing to filter,
use ↑ and ↓ to highlight a command, then press Enter to run it. Esc hides
the suggestions and keeps your input.

While waiting for the first text, Grot Code displays a spinner. The terminal
ignores typing until the reply finishes. Press Ctrl+C to interrupt it.
Piped input runs in order without a spinner.

Interactive replies format headings, lists, quotes, emphasis, links, inline
code and fenced code blocks. Add a language tag such as `ts`, `python` or
`bash` to a fence for syntax highlighting. Untagged and unsupported languages
stay plain. Formatting works one line at a time, so multiline syntax and
Markdown tables may appear as plain text. Set `NO_COLOR=1` to disable colors.
Conversation history and piped output retain the original Markdown.

After each completed interactive reply, Grot shows per-request token usage
and elapsed time, including the wait for the first text.

```text
Tokens  128 in · 32 out · 160 total  |  1.42 s
```

Input includes the conversation sent with that prompt. A `?` means the
provider omitted a count. Grot shows a total only when both counts are
available. The summary stays out of conversation history and piped output.

| Control | Effect |
| --- | --- |
| `/help` | List commands. |
| `/model` | Open the picker with the current selection highlighted. |
| `/model info` | Show the provider, requested ID and model reported by the last completed reply. |
| `/clear` | Forget the current conversation. |
| `/exit` or `exit` | End the session. |
| Ctrl+C during a reply | Interrupt generation and discard the incomplete turn. |

`/model info` runs locally. The reported ID comes from provider metadata and may
differ from the requested ID. It shows `Unknown` before the first completed reply,
after clearing or switching models, or when the reply lacks supported metadata.

## Pre-commit checks

A normal `pnpm install` runs `prepare` to configure Husky for this clone.
The local Git hooks path is `.husky/_`. Biome and lint-staged are local
development dependencies.

Before each commit, lint-staged runs Biome on staged files covered by
`biome.json`. It stages formatting and safe fixes while preserving unstaged
edits. If a check fails, resolve the reported issue, stage the correction,
and retry. Run `pnpm lint-staged` to check staged changes manually.

## Development checks

Start with the [development guide](docs/DEVELOPMENT.md) for the directory
map, import conventions, and examples of following a request through the code.

Run `pnpm test` to type-check, build, and run the offline suite without a
key. Run `pnpm typecheck` to check the source, scripts, TypeScript tests and
their helpers without building. TypeScript uses strict settings for project
code and skips internal declaration checks for dependencies
because the SDK declarations conflict with the project compiler settings.

esbuild resolves extensionless imports and the `@/` alias for `src/`.
To launch the compiled CLI, run
`pnpm build` followed by `node dist/index.js`. Use `pnpm lint` to check code
and `pnpm format` to format it. Both use the local Biome installation.

## Road to the first verified fix

| Planned release | What you’ll be able to do |
| --- | --- |
| v0.2.0 | Ask Grot Code to find the relevant code and show which files it read. |
| v0.3.0 | Review a proposed diff, decline or apply it, and undo the latest edit. |
| v0.4.0 | Approve a specific test command and see whether it passed, failed, or was interrupted. |

## Project documents

See the [changelog](CHANGELOG.md) for version history and the
[v0.1.0 specification](docs/releases/v0.1.0.md) for acceptance checks.

- [Product requirements](docs/PRD.md) explain who Grot Code is for and what the MVP must do.
- [Roadmap](docs/ROADMAP.md) lists release milestones and completion criteria.
- [v0.2.0 specification](docs/releases/v0.2.0.md) tracks read-only workspace access and verification.
- [Architecture](docs/ARCHITECTURE.md) describes streaming, session state, and tool permissions.
- [Contributor instructions](AGENTS.md) cover coding conventions, testing, and handoff.
