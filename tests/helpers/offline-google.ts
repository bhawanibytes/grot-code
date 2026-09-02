// Node preloads this module in the CLI subprocess before the SDK captures fetch.
import assert from "node:assert/strict"
import { appendFileSync } from "node:fs"
import { z } from "zod"

const replySchema = z.union([
    z.string(),
    z.object({ name: z.string(), args: z.record(z.string(), z.json()) }),
])
export type GoogleReply = z.infer<typeof replySchema>

const replies = z.array(replySchema).parse(JSON.parse(process.env.GROT_TEST_REPLIES ?? "[]"))
const log = process.env.GROT_TEST_LOG

globalThis.fetch = async (_url, init) => {
    assert.ok(log)
    assert.ok(typeof init?.body === "string")
    const entry = { body: init.body, stderrBytes: process.stderr.bytesWritten }
    appendFileSync(log, `${JSON.stringify(entry)}\n`)

    const reply = replies.shift()
    assert.ok(reply !== undefined, "Unexpected model request")
    const part = typeof reply === "string" ? { text: reply } : { functionCall: reply }
    const content = { role: "model", parts: [part] }
    const chunk = { candidates: [{ index: 0, content, finishReason: "STOP" }] }
    return new Response(`data: ${JSON.stringify(chunk)}\n\n`, {
        headers: { "content-type": "text/event-stream" },
    })
}
