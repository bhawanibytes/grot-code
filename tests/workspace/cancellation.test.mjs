import assert from "node:assert/strict"
import { open } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { listFiles } from "@/modules/workspace/list-files"
import { readFile } from "@/modules/workspace/read-file"
import { searchFiles } from "@/modules/workspace/search-files"
import { readBoundedText } from "@/modules/workspace/text"
import { tracedProject } from "../helpers/workspace"

test("an aborted workspace cannot begin another operation", async () => {
    const workspace = {
        signal: AbortSignal.abort(),
        get root() {
            throw new Error("unexpected workspace access")
        },
    }
    const aborted = { name: "AbortError" }
    await assert.rejects(listFiles(workspace), aborted)
    await assert.rejects(searchFiles(workspace, "text"), aborted)
    await assert.rejects(readFile(workspace, "src/index.ts"), aborted)
})

test("aborting after a scan skips the directory's file checks", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const controller = new AbortController()
    const turn = {
        ...workspace,
        signal: controller.signal,
        onActivity(event) {
            events.push(event)
            controller.abort()
        },
    }
    await assert.rejects(listFiles(turn, "src"), { name: "AbortError" })
    assert.deepEqual(events, [{ action: "list", path: "src" }])
})

test("cancellation between partial reads prevents another read", async (t) => {
    const { root } = await tracedProject(t)
    const file = await open(join(root, "src/index.ts"), "r")
    t.after(() => file.close())
    const stats = await file.stat({ bigint: true })
    const controller = new AbortController()
    const read = t.mock.method(file, "read", async () => {
        controller.abort()
        return { bytesRead: 1 }
    })
    await assert.rejects(readBoundedText(file, stats, controller.signal), { name: "AbortError" })
    assert.equal(read.mock.callCount(), 1)
})
