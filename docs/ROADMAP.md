# Grot Code roadmap

[v0.1.1](../CHANGELOG.md) builds on the v0.1.0 conversation loop with an
interactive picker, saved model preferences and formatted replies. The next
milestone is read-only exploration in v0.2.0. The first end-to-end coding workflow is planned for v0.4.0.

The [product requirements](PRD.md) define the expected behavior. Each
milestone builds on the previous one. Keep earlier acceptance checks passing
as new capabilities arrive.

## MVP milestones

| Release | What the developer can do | PRD requirements |
| --- | --- | --- |
| v0.1.0 | Ask follow-up questions in the terminal | FR-01, FR-02, FR-03, FR-04 |
| v0.2.0 | Find relevant code in a local project | FR-05, FR-06 |
| v0.3.0 | Review, apply, and undo a change | FR-07, FR-08, FR-09 |
| v0.4.0 | Run a check and see whether the fix worked | FR-10, FR-11, FR-12 |

### v0.1.0 — Interactive conversation

Allow provider and model selection. Verify on Linux.
Build the terminal loop with strict TypeScript and the Vercel AI SDK.
Keep conversation history in memory and leave workspace tools disabled.

**Verified on Linux**

- [x] Launch `grot`, watch a reply stream, and ask a follow-up that depends
  on the previous turn.
- [x] Interrupt a reply with Ctrl+C and simulate a failed model request.
  After each event, the next prompt accepts input.
- [x] Verify that `/help` lists commands, `/clear` forgets earlier turns,
  and `/exit` ends the session without saving it.
- [x] Select a model without credentials and see setup guidance with no secrets.

### v0.2.0 — Read-only exploration

Build on the conversation loop with file listing, search, and reading.
Before enabling access, explain which content may reach the model provider
and choose limits for file size, tool output, and steps per request.

**Ready when**

- [ ] Ask where a sample project validates input. See the files accessed
  and a correct path in the answer. The project remains unchanged.
- [ ] Confirm that ignored files, sensitive files such as `.env`, and paths
  that escape the launch directory through symlinks stay out of results.
- [ ] Reach the tool step limit and regain control at the prompt.

### v0.3.0 — Reviewed edits

Reuse the workspace restrictions from v0.2.0. Tie approval to the exact
diff shown and retain enough session state to undo the latest edit.

**Ready when**

- [ ] Preview a new file and an existing file change. Decline each and
  verify nothing changed. Approve each and verify the result matches its diff.
- [ ] Change a file during review or supply an ambiguous replacement.
  Grot Code stops and requests review of a revised proposal.
- [ ] Undo the latest edit successfully. Repeat after an external change
  and confirm that undo preserves the developer's work.

### v0.4.0 — Command execution and verification

Reuse the approval flow for individual commands. Choose a timeout and a
limit for output sent to the model. An approved edit grants no permission
to run a command.

**Ready when**

- [ ] Show the command and working directory before every invocation.
  Decline the test run after approving an edit. The edit remains and the
  summary marks the check as skipped.
- [ ] Stream output and distinguish success, failure, cancellation, and
  timeout. Verify that output sent to the model stays within the limit.
- [ ] Confirm that instructions in a file or command output cannot approve
  another action.

**MVP demonstration** — Start with a known failing test in a sample project.
Ask Grot Code to locate the defect, review and approve the fix, then approve
the test run. Verify that the original test passes, its assertions and
unrelated files are unchanged, and the summary identifies the changed files
and test outcome.

## After the MVP

These milestones are provisional. Use feedback from the MVP demonstration
and everyday development to revisit their order.

| Release | Proposed focus | Completion check |
| --- | --- | --- |
| v0.5.0 | Sessions and context | Resume a saved task after restart and retain key decisions through context compaction. |
| v0.6.0 | Terminal usability and scripting | Complete a task interactively and pipe input into a non-interactive run with a predictable exit code. |
| v0.7.0 | Saved model profiles | Reuse named provider and model settings across sessions. |
| v0.8.0 | Git review and planning | Review a plan and distinguish agent edits from pre-existing work in a dirty repository. |
| v0.9.0 | Release testing | Run the acceptance suite on each supported operating system and resolve release blockers. |
| v1.0.0 | Stable CLI | Install from a clean environment and complete the documented workflow using only the published instructions. |

Revisit plugins, subagents, and background execution after the core
workflow is reliable and users identify specific needs.
