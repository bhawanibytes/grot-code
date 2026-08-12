import assert from "node:assert/strict"
import { mkdir, symlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import {
    maxFileBytes,
    maxListedEntries,
    maxResultBytes,
    maxScannedEntries,
} from "@/configs/workspace"
import { listFiles } from "@/modules/workspace/list-files"
import { createWorkspace } from "@/modules/workspace/root"
import { createNamedFiles, temporaryProject, writeProjectFiles } from "../helpers/workspace"

test("list immediate children in stable name order without file contents", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeProjectFiles(root, {
        "z.txt": "private contents",
        "a.txt": "",
        "src/sub/child.ts": "nested",
    })
    const listing = await listFiles(workspace)
    assert.deepEqual(listing, {
        entries: [
            { name: "a.txt", kind: "file" },
            { name: "src", kind: "directory" },
            { name: "z.txt", kind: "file" },
        ],
        truncated: false,
    })
    assert.deepEqual(await listFiles(workspace, "."), listing)
    assert.deepEqual(await listFiles(workspace, "./src/"), {
        entries: [
            { name: "index.ts", kind: "file" },
            { name: "sub", kind: "directory" },
        ],
        truncated: false,
    })
})

test("an empty directory is distinct from a blocked, invalid or missing target", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await mkdir(join(root, "empty"))
    await symlink(sibling, join(root, "redirect"), "dir")
    await writeProjectFiles(root, {
        ".gitignore": "ignored/",
        "ignored/hidden": "hidden",
        "node_modules/hidden": "hidden",
    })
    assert.deepEqual(await listFiles(workspace, "empty"), { entries: [], truncated: false })
    for (const input of [
        null,
        "",
        "..",
        sibling,
        "redirect",
        "missing",
        "src/index.ts",
        "ignored",
        "node_modules",
    ]) {
        assert.equal(await listFiles(workspace, input), undefined, String(input))
    }
})

test("listing skips links, oversized files, binary data and malformed UTF-8", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await symlink(sibling, join(root, "redirect"), "dir")
    await symlink(join(root, "src", "index.ts"), join(root, "alias"), "file")
    await writeProjectFiles(root, {
        "large.txt": Buffer.alloc(maxFileBytes + 1, 65),
        "binary.dat": "hidden\0data",
        "invalid.txt": Buffer.from([0xff]),
    })
    assert.deepEqual(await listFiles(workspace), {
        entries: [{ name: "src", kind: "directory" }],
        truncated: false,
    })
})

test("only another visible entry triggers the listing limit", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const directory = join(root, "files")
    await mkdir(directory)
    const names = await createNamedFiles(directory, maxListedEntries)
    await writeFile(join(directory, ".env"), "hidden")
    const full = await listFiles(workspace, "files")
    assert.equal(full.truncated, false)
    assert.deepEqual(
        full.entries.map((entry) => entry.name),
        names,
    )

    await writeFile(join(directory, "last"), "")
    assert.deepEqual(await listFiles(workspace, "files"), {
        entries: full.entries,
        truncated: true,
        reason: "entry-limit",
    })
})

test("the scan budget includes skipped entries and reports an incomplete listing", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const directory = join(root, "files")
    await mkdir(directory)
    await createNamedFiles(directory, maxScannedEntries - 1, ".env.")
    assert.deepEqual(await listFiles(workspace, "files"), { entries: [], truncated: false })
    await writeFile(join(directory, ".env.last"), "")
    const limited = {
        entries: [],
        truncated: true,
        reason: "scan-limit",
    }
    assert.deepEqual(await listFiles(workspace, "files"), limited)
    await writeFile(join(directory, ".env.extra"), "")
    assert.deepEqual(await listFiles(workspace, "files"), limited)
})

test("the byte limit includes JSON escaping and truncation metadata", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const directory = join(root, "files")
    await mkdir(directory)
    const names = await createNamedFiles(directory, maxListedEntries, `${"🌱".repeat(50)}"`)
    const result = await listFiles(workspace, "files")
    assert.equal(result.truncated, true)
    assert.equal(result.reason, "byte-limit")
    assert.ok(Buffer.byteLength(JSON.stringify(result)) <= maxResultBytes)
    const count = result.entries.length
    assert.ok(count > 0 && count < names.length)
    assert.deepEqual(
        result.entries.map((entry) => entry.name),
        names.slice(0, count),
    )
    const next = { name: names[count], kind: "file" }
    const larger = { ...result, entries: [...result.entries, next] }
    assert.ok(Buffer.byteLength(JSON.stringify(larger)) > maxResultBytes)
})
