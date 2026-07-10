# Grot Code

Grot Code is a terminal coding assistant written in TypeScript with the
Vercel AI SDK. The first version streams answers and remembers earlier
turns during a session. File access, editing, and shell commands are planned.

## Run the development build

Use Node.js 24 or later and pnpm. Install dependencies from the repository root.

```sh
pnpm install --frozen-lockfile
```

## Pre-commit checks

A normal `pnpm install` runs `prepare` to configure Husky for this clone.
The local Git hooks path is `.husky/_`. Biome and lint-staged are local
development dependencies.

Before each commit, lint-staged runs Biome on staged files covered by
`biome.json`. It stages formatting and safe fixes while preserving unstaged
edits. If a check fails, resolve the reported issue, stage the correction,
and retry. Run `pnpm lint-staged` to check staged changes manually.

## Choose a provider and model

Run `pnpm dev` and use `/model <provider> <model-id>`. Run `/model` by
itself to see the active selection. A successful switch clears history
before another provider can receive a prompt. No model is preselected
unless you set a default.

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

### Set a default model

Grot sends requests directly to your selected provider without checking
prices or account credits. Your provider may charge for usage.

To use Gemini through Gateway, add these settings to your ignored `.env`
alongside `AI_GATEWAY_API_KEY`.

```dotenv
GROT_PROVIDER=gateway
GROT_MODEL=google/gemini-2.5-flash
```

Run `pnpm dev` to use the defaults. To override them at launch, run
`pnpm dev --provider gateway --model google/gemini-2.5-flash`.
The equivalent interactive command is `/model gateway google/gemini-2.5-flash`.

The development script loads the project’s `.env`. Exported values take
precedence. The compiled CLI uses the shell environment unless launched
with `node --env-file=.env dist/index.js`.

Each prompt and the current conversation go to the selected service.
Avoid pasting secrets. Clearing history cannot retract previously sent data.

## Try a conversation

Ask “Why might a TypeScript function return undefined?” Then ask “Can you
show me an example?” to check that the second answer uses earlier context.

| Control | Effect |
| --- | --- |
| `/help` | List commands. |
| `/clear` | Forget the current conversation. |
| `/exit` or `exit` | End the session. |
| Ctrl+C during a reply | Interrupt generation and discard the incomplete turn. |

## Development checks

Run `pnpm test` to type-check, build, and run the offline suite without a
key. Run `pnpm typecheck` to check the source alone. TypeScript checks
project code strictly and skips internal declaration checks for dependencies
because the SDK declarations conflict with the project compiler settings.

esbuild resolves extensionless imports. To launch the compiled CLI, run
`pnpm build` followed by `node dist/index.js`. Use `pnpm lint` to check code
and `pnpm format` to format it. Both fetch Biome on first use.

## Road to the first verified fix

| Planned release | What you’ll be able to do |
| --- | --- |
| v0.1.0 | Ask about an error you paste into the terminal and follow up on the explanation. |
| v0.2.0 | Ask Grot Code to find the relevant code and show which files it read. |
| v0.3.0 | Review a proposed diff, decline or apply it, and undo the latest edit. |
| v0.4.0 | Approve a specific test command and see whether it passed, failed, or was interrupted. |

## Project documents

Start with the [v0.1.0 specification](docs/releases/v0.1.0.md) for the
current implementation tasks and acceptance checks.

- [Product requirements](docs/PRD.md) explain who Grot Code is for and what the MVP must do.
- [Roadmap](docs/ROADMAP.md) lists release milestones and completion criteria.
- [Architecture](docs/ARCHITECTURE.md) describes streaming, session state, and tool permissions.
- [Contributor instructions](AGENTS.md) cover coding conventions, testing, and handoff.
