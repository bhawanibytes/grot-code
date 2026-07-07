# Grot Code

Grot Code is a coding agent for the terminal, written in TypeScript with
a planned Vercel AI SDK integration. The goal is to take a failing test from diagnosis to a
verified fix in one session. You review the diff and decide which commands run.

**Project status** — The interactive terminal runs an offline preview.
It streams a turn number and a fixed message so you can try the controls.
No prompts leave your machine. Live model integration is the next step.

## Run the development build

Use Node.js 24 or later and pnpm. From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Enter a prompt twice to see the turn number increase. Use `/clear` to
reset it, `/help` to list commands, and `/exit` to close the session.
Press Ctrl+C during a reply to interrupt it. The next prompt reuses the
interrupted turn number.

esbuild resolves extensionless imports in the CLI and tests.

Run `pnpm typecheck` for strict type checking and `pnpm test` to build
and run the offline tests. To run the compiled entry point separately,
use `pnpm build` followed by `node dist/index.js`.

Use `pnpm lint` to check code and `pnpm format` to apply formatting.
Both use a pinned version of Biome via `pnpm dlx` and need registry access
on first use.

## A preview of the first release

The first version of `grot` will support a conversation with one model.
Here’s an example of the intended experience.

```text
$ grot
> Why does TypeScript reject a string | undefined where a string is required?
The value could be undefined. Check it before passing it to the function.

> How can I do that while keeping empty strings?
Use an explicit check. For example, if (name !== undefined) greet(name).
```

Replies will stream as they arrive. Pressing Ctrl+C during a reply will
stop generation and return you to the prompt. Use `/help` to list commands,
`/clear` to forget earlier turns, and `/exit` to end the session.

Grot Code will keep conversation history in memory and send it with your
prompts to the configured model provider. The first release will have no
access to project files or shell commands.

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
