import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { maxReadLines, maxResultBytes } from "@/configs/workspace"
import { readFile } from "@/modules/workspace/read-file"
import { createWorkspace } from "@/modules/workspace/root"
import { temporaryProject } from "../helpers/workspace"

test("the line limit applies to the requested range and reports the first omitted line", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const source = Array.from({ length: 203 }, (_, i) => String(i + 1))
    await writeFile(join(root, "lines"), source.join("\n"))

    const exact = await readFile(workspace, "lines", { startLine: 3, endLine: 202 })
    assert.equal(exact.lines.length, maxReadLines)
    assert.equal(exact.truncated, false)
    assert.equal(exact.nextLine, undefined)

    const page = await readFile(workspace, "lines", { startLine: 3 })
    assert.equal(page.truncated, true)
    assert.equal(page.reason, "line-limit")
    assert.equal(page.startLine, 3)
    assert.equal(page.endLine, 202)
    assert.equal(page.nextLine, 203)
    assert.deepEqual(page.lines, exact.lines)

    const tail = await readFile(workspace, "lines", { startLine: page.nextLine })
    assert.deepEqual(tail.lines, [{ number: 203, text: "203" }])
    assert.equal(tail.truncated, false)
})

test("a result of exactly 16 KiB fits and one extra byte marks a partial line", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const target = join(root, "one")
    await writeFile(target, "\n")
    const blank = await readFile(workspace, "one")
    const text = "a".repeat(maxResultBytes - Buffer.byteLength(JSON.stringify(blank)))
    await writeFile(target, text)

    const exact = await readFile(workspace, "one")
    assert.equal(Buffer.byteLength(JSON.stringify(exact)), maxResultBytes)
    assert.equal(exact.truncated, false)

    await writeFile(target, `${text}a`)
    const clipped = await readFile(workspace, "one")
    assert.equal(clipped.reason, "byte-limit")
    assert.equal(clipped.lines[0].partial, true)
    assert.equal(clipped.nextLine, undefined)
    assert.equal(Buffer.byteLength(JSON.stringify(clipped)), maxResultBytes)
})

test("the byte limit defers a whole line when it can fit on the next page", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const text = '"\\'.repeat(2500)
    await writeFile(join(root, "escaped"), [text, text, "tail"].join("\n"))

    const page = await readFile(workspace, "escaped")
    assert.equal(page.reason, "byte-limit")
    assert.equal(page.nextLine, 2)
    assert.deepEqual(page.lines, [{ number: 1, text }])
    assert.ok(Buffer.byteLength(JSON.stringify(page)) <= maxResultBytes)
    const rest = await readFile(workspace, "escaped", { startLine: page.nextLine })
    assert.equal(rest.truncated, false)
    assert.deepEqual(rest.lines, [
        { number: 2, text },
        { number: 3, text: "tail" },
    ])
})

test("the byte limit takes priority and repeated reads preserve every whole line", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const source = Array.from({ length: maxReadLines + 1 }, (_, i) => `${i} ${"🌱".repeat(40)}`)
    await writeFile(join(root, "many"), source.join("\n"))
    const collected = []
    let startLine = 1

    while (startLine <= source.length) {
        const page = await readFile(workspace, "many", { startLine })
        assert.equal(page.startLine, startLine)
        assert.ok(Buffer.byteLength(JSON.stringify(page)) <= maxResultBytes)
        collected.push(...page.lines.map((line) => line.text))
        if (!page.truncated) break

        assert.equal(page.reason, "byte-limit")
        assert.equal(page.nextLine, collected.length + 1)
        assert.ok(page.nextLine > startLine)
        startLine = page.nextLine
    }
    assert.deepEqual(collected, source)
})

test("a long first line keeps whole Unicode characters and leaves the next line accessible", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const text = '🌱\t"\\'.repeat(6000)
    await writeFile(join(root, "long"), ["before", text, "after"].join("\n"))
    const page = await readFile(workspace, "long", { startLine: 2 })

    assert.equal(page.truncated, true)
    assert.equal(page.reason, "byte-limit")
    assert.equal(page.nextLine, 3)
    assert.equal(page.endLine, 2)
    assert.equal(page.lines[0].partial, true)
    const prefix = page.lines[0].text
    assert.ok(prefix.length > 0 && text.startsWith(prefix))
    assert.ok(prefix.isWellFormed())
    assert.ok(Buffer.byteLength(JSON.stringify(page)) <= maxResultBytes)
})
