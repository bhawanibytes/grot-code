import assert from "node:assert/strict"
import { createInterface } from "node:readline"
import { PassThrough } from "node:stream"
import { test } from "node:test"
import { suggestCommands } from "../src/cli/command-suggestions"
import { keys } from "./helpers/keys"

function prompt(t) {
    const input = new PassThrough()
    const output = new PassThrough()
    let text = ""
    output.on("data", (chunk) => {
        text += chunk
    })
    const terminal = createInterface({ input, output, historySize: 0, terminal: true })
    const lines = []
    terminal.on("line", (line) => lines.push(line))
    suggestCommands(terminal, input, output)
    terminal.prompt()
    t.after(() => terminal.close())

    function press(...sequence) {
        input.write(sequence.join(""))
    }

    return { input, press, read: () => text, terminal, lines }
}

test("slash lists commands and arrow keys wrap around the list", (t) => {
    const { press, read, lines } = prompt(t)
    press("/")
    assert.match(read(), /❯ \/help.*\/model info/s)
    press(keys.down, keys.enter)
    press("/", keys.up, keys.enter)
    assert.deepEqual(lines, ["/clear", "/model info"])
})

test("typing filters commands and Enter completes the selected name", (t) => {
    const { press, read, lines } = prompt(t)
    press("/m")
    const offset = read().length
    press("o")
    const menu = read().slice(offset)
    assert.doesNotMatch(menu, /\/clear/)
    assert.match(menu, /❯ \/model/)

    press(keys.enter)
    press("/m", keys.down, keys.enter)
    press("/model i", keys.enter)
    press("/m", keys.backspace, "h", keys.enter)
    assert.deepEqual(lines, ["/model", "/model info", "/model info", "/help"])
})

test("manual model arguments and ordinary input pass through unchanged", (t) => {
    const { press, lines } = prompt(t)
    press("/model google demo", keys.enter)
    press("/unknown", keys.enter)
    press("hello /h", keys.enter)
    assert.deepEqual(lines, ["/model google demo", "/unknown", "hello /h"])
})

test("escape keeps the typed prefix and closing detaches the keyboard listeners", (t) => {
    const { input, press, terminal, lines } = prompt(t)
    press("/cl")
    input.emit("keypress", keys.escape, { name: "escape" })
    press(keys.enter)
    assert.deepEqual(lines, ["/cl"])
    terminal.close()
    assert.equal(input.listenerCount("keypress"), 0)
})
