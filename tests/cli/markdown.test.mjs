import assert from "node:assert/strict"
import { test } from "node:test"
import { stripVTControlCharacters } from "node:util"
import { initialMarkdown, renderMarkdown } from "@/cli/render/markdown/stream"
import { color, plain } from "@/cli/terminal/style"

function render(chunks, style = plain) {
    let state = initialMarkdown
    let text = ""
    for (const chunk of chunks) {
        const result = renderMarkdown(state, chunk, style)
        text += result.text
        state = result.state
    }
    return text + renderMarkdown(state, "", style, true).text
}

test("plain text streams immediately and a final Markdown line is flushed", () => {
    const start = renderMarkdown(initialMarkdown, "Hello ", plain)
    assert.equal(start.text, "Hello ")
    const partial = renderMarkdown(initialMarkdown, "Hello **wor", plain)
    assert.equal(partial.text, "Hello ")
    assert.equal(partial.state.pending, "**wor")
    assert.equal(render(["Hello ", "**wo", "rld**"]), "Hello world")
})

test("headings, quotes, lists, emphasis and links render across chunk boundaries", () => {
    const markdown = [
        "## **Grot** Code",
        "> Try *this*",
        "- Use `pnpm dev`",
        "- [Docs](https://example.org)",
        "1. ~~Old~~ New",
    ].join("\n")
    const expected = [
        "Grot Code",
        "│ Try this",
        "• Use pnpm dev",
        "• Docs (https://example.org)",
        "1. Old New",
    ].join("\n")
    assert.equal(render([markdown]), expected)
    assert.equal(render([...markdown]), expected)
    assert.equal(stripVTControlCharacters(render([...markdown], color)), expected)
})

test("escaped punctuation and inline code stay literal across chunks", () => {
    assert.equal(render(["\\*literal\\* and `", "**code**`"]), "*literal* and **code**")
})

test("fenced code is highlighted across split markers without parsing Markdown inside it", () => {
    const code = 'const label = "**literal**"'
    const source = ["```ts", code, "```", "**Done**"].join("\n")
    const result = render([...source], color)
    assert.equal(result, render([source], color))
    assert.ok(result.includes(color("magenta", "const")))
    assert.ok(result.includes(color("green", '"**literal**"')))
    assert.equal(stripVTControlCharacters(result), `╭─ ts\n│ ${code}\n╰──\nDone`)
})

test("unsupported and unclosed fences preserve code, indentation and shorter fences", () => {
    const source = "~~~~unknown\n  a * b\n~~~\n  **literal**"
    assert.equal(render([source]), "╭─ unknown\n│   a * b\n│ ~~~\n│   **literal**")
    assert.equal(render(["```\n  a > b\n```"]), "╭─ code\n│   a > b\n╰──")
})

test("provider control characters cannot clear the terminal or set its title", () => {
    const text = render(["\x1b[2Jfirst\r\n\x1b]0;title\x07last", "\x1b", "[3J"])
    assert.doesNotMatch(text, /[\p{Cc}&&[^\n]]/v)
    assert.match(text, /first\nlast/)
})
