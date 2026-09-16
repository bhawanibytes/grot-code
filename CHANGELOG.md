# Changelog

## Unreleased

- Add `--workspace` for read-only directory listing, literal search and
  numbered file reads. Each launch requires a fresh opt-in.
- Let the model find files by a literal filename or path fragment with
  `findFiles`. Discovery returns paths without sharing file contents.
- Report workspace activity on stderr. Limit each prompt to four tool calls
  and five model requests. Ctrl+C stops exploration and preserves earlier turns.
- Group consecutive searches and inspections by directory in interactive
  terminals. Redirected traces retain one line per access.
- Guide code searches toward source definitions. Recommend a content search
  when filename discovery misses and only one call remains.
- Skip duplicate workspace lookups within a prompt. After a source read,
  ask the model to answer from the evidence it has.
- Use one remaining request to recover an empty reply or trailing tool
  markup after a successful lookup. Disable tools during recovery and
  distinguish missing answer text from provider errors and tool limits.
- When tools are disabled, ask the model to answer from the available
  results, cite relevant source lines and explain any gaps.

## 0.1.1 — Terminal experience

### Startup and model selection

- See the version, selected provider and model, and command shortcuts on
  startup. Use `--version` or `-v` without setting an API key.
- Choose a provider and model with arrow keys and Enter. Type to filter
  SDK suggestions, or supply an ID with `/model <provider> <model-id>`.
- Remember the provider and model across launches. Flags and environment
  defaults take priority. Conversation history stays in memory.
- Keep history when reselecting the current model. Use `/clear` to reset it.
- Type `/` for command suggestions. Use `/model info` to compare the requested
  model with the last model ID reported by the provider, when available.

### Replies

- Show a spinner while waiting. Ignore typing during interactive replies
  while keeping Ctrl+C available.
- Format Markdown and highlight fenced code in interactive replies. History
  and piped output retain the original text.
- Show elapsed time and available token usage after each completed
  interactive reply.

### Verification

The offline suite covers startup, model preferences, provider adapters,
streaming, interruption and terminal rendering. Manual Linux checks covered
the picker, narrow terminals, and startup with and without color. The scope
remains [interactive conversation](docs/releases/v0.1.0.md).

## 0.1.0 — Interactive conversation

Grot Code's first CLI milestone lets developers discuss code and errors
from the terminal. Each session keeps completed exchanges in memory.

### Added

- Stream replies and ask follow-up questions without repeating context.
- Choose Vercel AI Gateway, Google Gemini, OpenAI, or Anthropic at startup
  or with `/model`. Switching models clears the current conversation.
- Interrupt a reply with Ctrl+C and keep earlier completed turns.
- Use `/help`, `/clear`, and `/exit` without sending a model request.
- Recover from failed requests without restarting the session.

### Scope and verification

The CLI sends the conversation to the selected service. It has no workspace
tools, shell execution, or saved transcripts. Provider usage may incur charges.

Linux verification included live Google and Gateway conversations. Direct
OpenAI and Anthropic requests were tested with simulated HTTP responses.
See the [acceptance results](docs/releases/v0.1.0.md#verification-notes).
