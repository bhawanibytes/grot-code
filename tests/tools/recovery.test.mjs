import assert from "node:assert/strict"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"
import { stripVTControlCharacters } from "node:util"
import { interactiveChat } from "../helpers/interactive-chat"
import { keys } from "../helpers/keys"
import { answer, ask, requestTool, response, toolCall, workspaceAgent } from "../helpers/tool-model"
import { tracedProject, writeProjectFiles } from "../helpers/workspace"

test("Ctrl+C stops a running search, restores one prompt and permits another turn", async (t) => {
    const { root, workspace, events } = await tracedProject(t)
    await writeProjectFiles(root, { "a.txt": "first", "b.txt": "later" })
    const interrupted = Promise.withResolvers()
    const turn = {
        ...workspace,
        onActivity(event) {
            events.push(event)
            if (event.action !== "search") return
            cli.input.write(keys.ctrlC)
            interrupted.resolve()
        },
    }
    const search = requestTool({ toolName: "searchFiles", input: { query: "later" } }, 1)
    const { agent, requests } = workspaceAgent(turn, [search, answer("Recovered")])
    const listeners = process.listenerCount("SIGINT")
    const cli = await interactiveChat(agent.model)
    t.after(() => cli.input.end())
    cli.input.write("search\r")
    await interrupted.promise
    await setImmediate()
    assert.equal(stripVTControlCharacters(cli.read()).split("[Interrupted]").at(-1), "\n> ")
    assert.equal(process.listenerCount("SIGINT"), listeners)
    assert.equal(requests[0].abortSignal.aborted, true)
    cli.input.write("retry\r")
    await setImmediate()
    cli.input.write("/exit\r")
    const { session } = await cli.done
    assert.deepEqual(events, [
        { action: "list", path: "." },
        { action: "search", path: "a.txt" },
    ])
    assert.equal(requests.length, 2)
    assert.deepEqual(session.conversation.agent.history, [
        { role: "user", content: "retry" },
        { role: "assistant", content: "Recovered" },
    ])
})

test("a rejected tool request gives a chat retry path without leaking the error", async (t) => {
    const { workspace } = await tracedProject(t)
    const failure = Object.assign(new Error("private detail"), { statusCode: 400 })
    const rejected = response([{ type: "error", error: failure }], "error")
    const { agent, requests } = workspaceAgent(workspace, [answer("Hi"), rejected, answer("OK")])
    const previous = await ask(agent, "Hello")
    const failed = await ask(previous.agent, "Request")
    assert.equal(failed.outcome.status, "failed")
    assert.match(failed.outcome.reason, /400.*without --workspace/)
    assert.doesNotMatch(failed.outcome.reason, /private detail/)
    assert.equal(failed.agent, previous.agent)
    assert.equal(requests.length, 2)
    const next = await ask(failed.agent, "Retry")
    assert.deepEqual(next.chunks, ["OK"])
    assert.doesNotMatch(JSON.stringify(requests.at(-1).prompt), /Request/)
})

test("intermediate assistant text stays out of the reply and history", async (t) => {
    const { workspace } = await tracedProject(t)
    const step = response(
        [
            { type: "text-start", id: "note" },
            { type: "text-delta", id: "note", delta: "Looking up files" },
            { type: "text-end", id: "note" },
            toolCall("listFiles", {}, 1),
        ],
        "tool-calls",
    )
    const { agent } = workspaceAgent(workspace, [step, answer("Final answer")])
    const result = await ask(agent, "Find files")
    assert.deepEqual(result.chunks, ["Final answer"])
    assert.equal(result.agent.history.at(-1).content, "Final answer")
})
