# Grot Code

Grot Code is a coding agent for the terminal, planned in TypeScript with
the Vercel AI SDK. The goal is to take a failing test from diagnosis to a
verified fix in one session. You review the diff and decide which commands run.

**Project status** — Planning v0.1.0. This repository contains the design
and release specifications. There is no CLI to install yet.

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
