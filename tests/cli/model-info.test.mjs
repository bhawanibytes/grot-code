import assert from "node:assert/strict"
import { test } from "node:test"
import { handleCommand } from "@/cli/commands/handler"
import { reportedModel } from "@/lib/ai/metadata"
import { selectModel } from "@/lib/ai/provider"
import { createSession } from "@/modules/session/session"
import { send } from "../helpers/session"

function googleReply(modelVersion) {
    const content = { role: "model", parts: [{ text: "I am a different model" }] }
    const chunk = { modelVersion, candidates: [{ index: 0, content, finishReason: "STOP" }] }
    return new Response(`data: ${JSON.stringify(chunk)}\n\n`, {
        headers: { "content-type": "text/event-stream" },
    })
}

function googleSession(...replies) {
    const request = async () => replies.shift()
    return createSession((selection) =>
        selectModel(selection, { GEMINI_API_KEY: "offline" }, request),
    )
}

async function info(session) {
    const result = await handleCommand(session, "/model info")
    return result.message
}

test("model info shows only the last completed Google response", async () => {
    const failure = Response.json({ error: { message: "private" } }, { status: 503 })
    const initial = googleSession(googleReply("served-version"), failure)
    assert.equal(await info(initial), "No model selected")

    const selected = await handleCommand(initial, "/model google requested")
    assert.match(await info(selected.session), /Reported model +Unknown/)

    const first = await send(selected.session, "hello")
    assert.equal(first.outcome.status, "completed")
    const details = await info(first.session)
    assert.match(details, /Provider +google/)
    assert.match(details, /Requested model +requested/)
    assert.match(details, /Reported model +served-version/)

    const second = await send(first.session, "again")
    assert.equal(second.outcome.status, "failed")
    assert.equal(await info(second.session), details)
})

test("a reply without metadata resets the reported ID", async () => {
    const initial = googleSession(googleReply("served"), googleReply())
    const selected = await handleCommand(initial, "/model google first")
    const first = await send(selected.session, "hello")
    const second = await send(first.session, "again")

    assert.match(await info(first.session), /Reported model +served/)
    assert.equal(second.outcome.status, "completed")
    assert.match(await info(second.session), /Reported model +Unknown/)
})

test("switching models clears the last reported ID", async () => {
    const initial = googleSession(googleReply("served"))
    const selected = await handleCommand(initial, "/model google first")
    const first = await send(selected.session, "hello")
    const second = await handleCommand(first.session, "/model google second")
    assert.match(await info(first.session), /Reported model +served/)
    assert.match(await info(second.session), /Reported model +Unknown/)
})

test("model metadata accepts provider IDs and ignores generated text and control codes", () => {
    assert.equal(reportedModel({ response: { model: "version-1" } }), "version-1")
    assert.equal(reportedModel({ message: { model: "version-2" } }), "version-2")
    assert.equal(reportedModel({ model: "publisher/version-3" }), "publisher/version-3")
    assert.equal(reportedModel({ text: "I am version-4" }), undefined)
    assert.equal(reportedModel({ modelVersion: "unsafe\x1b[2J" }), undefined)
})

test("model commands explain when a selection keeps or resets history", async () => {
    const initial = googleSession()
    assert.match((await handleCommand(initial, "hi")).message, /\/model/)

    const selected = await handleCommand(initial, "/model google first")
    assert.equal(selected.message, "Selected google · first.")

    const same = await handleCommand(selected.session, "/model google first")
    assert.equal(same.message, "Already using google · first. History kept.")

    const next = await handleCommand(same.session, "/model google second")
    assert.equal(next.message, "Selected google · second. History cleared.")

    const invalid = await handleCommand(next.session, "/model bad model")
    assert.equal(invalid.session, next.session)
    assert.match(invalid.message, /Choose gateway/)
})
