# Changelog

## Unreleased

- Format Markdown and highlight fenced code in interactive replies while
  preserving the original text in history and piped output.

- Show input, output and total token counts plus elapsed time after each
  completed interactive reply.

- Remember the provider and model chosen with the picker or `/model` across
  restarts. Startup flags and environment defaults still take priority.

- Show a spinner until the first reply text arrives. Ignore typing during
  interactive replies while keeping Ctrl+C available.

- Choose a provider and model with arrow keys and Enter at startup or with
  `/model`. Type to filter the SDK suggestions, or press Esc to cancel.

- Selecting the active provider and model again with `/model` now preserves
  conversation history. Use `/clear` to reset it explicitly.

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
