import assert from "node:assert/strict"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { stripVTControlCharacters } from "node:util"
import { interactiveChat } from "../helpers/interactive-chat"
import { keys } from "../helpers/keys"

const clearLine = "\x1b[2K"

test("the first text replaces the spinner and busy keystrokes never reach readline", async () => {
    const first = Promise.withResolvers()
    const last = Promise.withResolvers()
    const requests = []

    async function* model(messages) {
        requests.push(messages)
        yield ""
        await first.promise
        yield "Hello"
        await last.promise
        yield " there"
        yield { usage: { inputTokens: 20, outputTokens: 5 } }
    }

    const { input, read, done } = await interactiveChat(model)
    input.write("hi\r")
    await setImmediate()
    assert.match(read(), /Waiting for reply/)
    input.write("ignored\r")
    input.write("/model\r")

    first.resolve()
    await setImmediate()
    assert.ok(read().endsWith(`${clearLine}Hello`))
    input.write("/clear\r")
    input.write(keys.down + keys.enter)
    last.resolve()
    await setImmediate()

    const reply = read().split(clearLine).at(-1)
    assert.match(
        stripVTControlCharacters(reply),
        /^Hello there\nTokens {2}20 in · 5 out · 25 total {2}\| {2}\d+(?:\.\d+)? (?:ms|s)\n> $/,
    )
    assert.doesNotMatch(read(), /ignored|\/clear|\/model/)
    assert.equal(requests.length, 1)

    input.write("/exit\r")
    const result = await done
    assert.equal(result.session.conversation.agent.history.length, 2)
    assert.equal(input.isRaw, false)
    assert.equal(input.listenerCount("data"), 0)
})

test("Ctrl+C while waiting clears the spinner and restores input", async () => {
    const gate = Promise.withResolvers()
    async function* model() {
        await gate.promise
        yield "late"
    }

    const { input, read, done } = await interactiveChat(model)
    input.write("hi\r")
    await setImmediate()
    input.write(keys.ctrlC)
    await setImmediate()
    gate.resolve()
    await setImmediate()
    const after = read().split(clearLine).at(-1)
    assert.equal(stripVTControlCharacters(after), "\n[Interrupted]\n> ")

    input.write("/exit\r")
    const result = await done
    assert.equal(result.session.conversation.agent.history.length, 0)
})

test("a failure before any text clears the spinner and allows another turn", async () => {
    async function* model(messages) {
        if (messages[0].content === "fail") throw new Error("private")
        yield "success"
    }

    const { input, read, done } = await interactiveChat(model)
    input.write("fail\r")
    await setImmediate()
    assert.ok(read().includes(`${clearLine}\n[Request failed. Try again.]`))
    assert.doesNotMatch(read(), /private|Tokens|Token usage/)

    input.write("again\r")
    await setImmediate()
    assert.ok(read().includes(`${clearLine}success\nToken usage unavailable`))
    input.write("/exit\r")
    await done
})

test("Markdown affects display only and a code fence never leaks into the next turn", async () => {
    const requests = []
    async function* model(messages) {
        requests.push(messages)
        if (messages.length === 1) {
            yield "## Title\n```ts\n"
            yield "const n = 1"
        } else {
            yield "**Next reply**"
        }
    }

    const { input, read, done } = await interactiveChat(model)
    input.write("first\r")
    await setImmediate()
    input.write("second\r")
    await setImmediate()
    input.write("/exit\r")
    await done

    const display = stripVTControlCharacters(read())
    assert.match(display, /Title\n╭─ ts\n│ const n = 1\nToken usage/)
    assert.match(display, /Next reply\nToken usage/)
    assert.equal(requests[1][1].content, "## Title\n```ts\nconst n = 1")
})
