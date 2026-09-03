import assert from "node:assert/strict"
import { PassThrough } from "node:stream"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { stripVTControlCharacters } from "node:util"
import { runCli } from "@/cli/run"
import { createTerminal } from "@/cli/terminal/terminal"
import type { Message, StreamModel } from "@/modules/agent/types"
import { createSession, startConversation } from "@/modules/session/session"

function session(model: StreamModel, isTTY = false) {
    const input = Object.assign(new PassThrough(), { isTTY })
    const output = Object.assign(new PassThrough(), { isTTY })
    let text = ""
    output.on("data", (chunk: Buffer) => {
        text += chunk
    })
    async function start() {
        const initial = createSession(() => model)
        const selected = await startConversation(initial, {
            provider: "gateway",
            model: "test/model",
        })
        await runCli(selected, createTerminal(input, output))
    }
    const done = start()
    const read = () => stripVTControlCharacters(text).replaceAll("\r", "")
    return { input, done, read }
}

test("commands stay local and clear resets history", async () => {
    const requests: (readonly Message[])[] = []
    const cli = session(async function* (messages) {
        requests.push(messages)
        yield "ok"
        yield { usage: { inputTokens: 7, outputTokens: 1 } }
    })
    cli.input.end("  \n/help\nfirst\nsecond\n/clear\nnew\n/exit\nignored\n")
    await cli.done
    assert.match(cli.read(), /^Grot Code/)
    assert.doesNotMatch(cli.read(), /Waiting for reply|Tokens|Token usage/)
    assert.match(cli.read(), /\/help.*\n\/clear.*\n\/exit/)
    const lengths = requests.map((messages) => messages.length)
    assert.deepEqual(lengths, [1, 3, 1])
    assert.deepEqual(requests[2], [{ role: "user", content: "new" }])
})

test("Ctrl+C interrupts a paused reply and restores one prompt", async () => {
    const gate = Promise.withResolvers<void>()
    const listeners = process.listenerCount("SIGINT")
    const cli = session(async function* () {
        yield "partial"
        await gate.promise
        yield "late"
    }, true)
    cli.input.write("hello\n")
    await setImmediate()
    assert.match(cli.read(), /hello\npartial$/)
    cli.input.write("\x03")
    await setImmediate()
    gate.resolve()
    await setImmediate()
    assert.match(cli.read(), /partial\n\[Interrupted\]\n> $/)
    assert.equal(process.listenerCount("SIGINT"), listeners)
    cli.input.end("/exit\n")
    await cli.done
})

test("a failed request hides provider details and accepts a retry", async () => {
    const cli = session(async function* (messages) {
        if (messages[0]?.content === "fail") throw new Error("private details")
        yield "recovered"
    })
    cli.input.write("fail\n")
    await setImmediate()
    assert.match(cli.read(), /\[Request failed. Try again.\]\n> $/)
    cli.input.end("retry\n")
    await cli.done
    assert.doesNotMatch(cli.read(), /private details/)
    assert.match(cli.read(), /recovered/)
})

test("shows a safe diagnostic and handles bare exit locally", async () => {
    let calls = 0
    const cli = session(() => {
        calls++
        throw Object.assign(new Error("private"), { statusCode: 401 })
    })
    cli.input.end("hi\nexit\n")
    await cli.done
    assert.match(cli.read(), /Authentication failed \(401\)/)
    assert.doesNotMatch(cli.read(), /private/)
    assert.equal(calls, 1)
})

test("piped output preserves original Markdown", async () => {
    const markdown = "## Heading\n**bold**\n```ts\nconst n = 1\n```"
    const cli = session(async function* () {
        yield markdown
    })
    cli.input.end("hello\n/exit\n")
    await cli.done
    assert.ok(cli.read().includes(markdown))
})
