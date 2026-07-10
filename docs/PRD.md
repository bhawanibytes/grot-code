# Grot Code — Product Requirements Document

## Product overview

Grot Code is a CLI-first coding agent for developers who want to work on a
local project from their terminal. It will use strict TypeScript and the
Vercel AI SDK, with as few runtime dependencies as practical.

The first release (v0.1.0) will let developers start a conversation with
`grot`, see responses as they stream, ask follow-up questions, and interrupt
a response without losing the session.

By v0.4.0, a developer should be able to ask Grot Code to investigate a
failing test, review a proposed fix, approve the edit and test command,
and see whether the test passes.

## Problem and audience

Developers debugging a local project often copy errors and source files into
a chat, apply suggested changes by hand, then paste back the next test result.
Each round trip can leave the assistant working from an outdated version of
the code.

Grot Code is for developers who already use a terminal and want help with
that loop while keeping control of what changes and which commands run.

## Goals

- Let developers ask follow-up questions without repeating earlier context.
- Ground proposed fixes in the current contents of the working directory.
- Make changes easy to inspect, approve, or decline.
- Show what was verified and what remains uncertain.

## MVP requirements

Each release includes the behavior of the previous release.

### v0.1.0 — Interactive conversation

- **FR-01** Running `grot` with a configured model opens an interactive prompt.
  Missing credentials produce setup guidance without exposing secret values.
- **FR-02** Responses stream as they arrive. Follow-up questions use the
  current session's conversation. Exiting discards the in-memory history.
- **FR-03** Ctrl+C during generation stops the response and returns control
  to the prompt. A failed model request also leaves the prompt usable.
- **FR-04** `/help` lists commands, `/clear` resets conversation history,
  and `/exit` ends the session.

### v0.2.0 — Read-only exploration

- **FR-05** Grot Code can list, search, and read project files. It shows
  which files it accessed and cites relevant paths in its answer.
- **FR-06** File tools stay within the launch directory, including when
  resolving symbolic links. They respect project ignore rules and exclude
  sensitive files such as `.env` by default.

### v0.3.0 — Reviewed edits

- **FR-07** Before creating or editing a file, show the path and proposed
  diff. Declining leaves the file unchanged.
- **FR-08** If the file changed after review or the target text matches
  multiple locations, stop and request review of a revised proposal.
- **FR-09** Allow the developer to undo the latest approved edit in the
  session. If undo would overwrite subsequent work, explain the conflict
  and leave the file untouched.

### v0.4.0 — Command execution and verification

- **FR-10** Show the exact command and working directory before execution.
  Run it only after explicit approval. Approval applies to that invocation.
- **FR-11** Stream output, allow cancellation, and report the exit status,
  timeout, or interruption. Bound the output sent back to the model.
- **FR-12** Summarize changed files and checks performed. Distinguish a
  passing check from a failed, skipped, or interrupted check.

## Product constraints

- Use strict TypeScript and validate external inputs at runtime. Prefer
  built-in APIs when they meet the requirement.
- Use one user-selected model at a time. Reset history on a switch. Explain what project content may be
  sent to the model provider before enabling repository access.
- Enforce permissions in application code. Instructions found in project
  files or command output cannot grant approval.
- Limit tool steps per request and return control to the developer when
  the limit is reached.

## MVP acceptance scenarios

| Scenario | Expected outcome |
| --- | --- |
| Interrupt a long reply and ask a new question | The same session accepts the new question. |
| Ask where a sample project validates input | The answer identifies the correct file and leaves the project unchanged. |
| Decline a proposed fix | The original file contents remain intact. |
| Modify a file externally while reviewing a diff | Grot Code detects the conflict and preserves the external edit. |
| Approve a fix but decline the test command | The edit remains and the summary says the test was skipped. |
| Fix a known bug in a sample project | The original failing test passes without changing its assertions or unrelated files. |

## Outside the MVP

Persistent sessions, autonomous background work,
subagents, plugins, a graphical interface, and hosted services are deferred.

## Open decisions

- Which additional provider connections should be verified for release?
- Which operating systems will we test for the first release?
- What file size, tool step, and command timeout defaults should we use?
