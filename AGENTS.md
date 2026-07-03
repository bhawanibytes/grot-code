# Working on Grot Code

Grot Code is a CLI-first coding agent built with TypeScript and the Vercel
AI SDK. These instructions apply to contributors working in this repository.

## Start each task

1. Read the [active release specification](docs/releases/v0.1.0.md) for
   scope and acceptance checks. Use the [PRD](docs/PRD.md) for requirements,
   the [architecture](docs/ARCHITECTURE.md) for module boundaries, and the
   [roadmap](docs/ROADMAP.md) for release order.
2. Inspect the relevant files and existing changes. Preserve unrelated work.
3. Complete one requested change with its tests and any necessary documentation.
   Leave later milestones for separate changes.

## Current scope

The first release targets FR-01 through FR-04.
The `grot` executable will stream conversations with one configured model
and keep completed turns in memory. Keep workspace access, shell execution,
persistent sessions, and model switching out of the v0.1.0 product.

## Implementation conventions

- Keep files small and focused on one responsibility. Break long functions
  into short, named operations. Move distinct responsibilities into separate
  modules and keep shared test helpers separate from test cases.
- Use one pnpm package, Node.js, ESM, and strict TypeScript. Avoid explicit
  `any` and unchecked casts. Narrow `unknown` values at external boundaries.
- Omit extensions on relative module imports and re-exports in source and
  tests, including type imports. For example, use `./agent/stream`.
  Keep explicit filenames for data files such as `package.json`.
- Validate configuration with Zod. Infer types from schemas where practical.
- Check Node.js built-ins and existing dependencies before adding a package.
  Explain what a new dependency provides and update the lockfile with pnpm.
- Keep terminal I/O in `src/cli.ts`. Handle `/help`, `/clear`, `/exit`, and
  blank input locally. Allow one active turn at a time.
- Keep session history in `src/agent.ts` and streaming in `src/agent/stream.ts`.
  Accept a model and abort signal from the caller. Append the prompt and reply together on success.
- On cancellation or failure, preserve earlier turns, ignore late chunks,
  remove turn listeners, and restore the prompt exactly once.
- Validate settings in `src/config.ts` and wire components in `src/index.ts`.
  Name missing settings in errors. Keep credentials and raw provider errors
  out of terminal output, fixtures, and commits.

## Verification

For documentation changes, check relative links and compare the affected
requirements with the release specification. Keep planned behavior clearly
identified until implementation and verification are complete.

Check `package.json` for available scripts. The checks are `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build`.
Run the relevant checks for each change. Report what passed and what could
not be verified.

Use `node:test` with a controllable fake model for the default offline suite.
Check request history and emitted chunks, including interruption during a
stream and recovery after failure. Keep live provider checks separate from
the default suite.

## Handoff

Summarize the change and verification. The maintainer runs Git commands
manually. Provide commands that stage only the intended files and use a
Conventional Commits message. When the maintainer supplies a date, set
both author and committer timestamps between 20:00 and 22:00 IST (UTC+05:30)
on that date. Leave staging, committing, and pushing to the maintainer.
