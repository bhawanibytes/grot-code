import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import {
    maxExcerptCharacters,
    maxFileBytes,
    maxListedEntries,
    maxResultBytes,
    maxScannedEntries,
    maxSearchBytes,
    maxSearchMatches,
} from "@/configs/workspace"
import { createWorkspace } from "@/modules/workspace/root"
import { searchFiles } from "@/modules/workspace/search-files"
import { createNamedFiles, temporaryProject, writeProjectFiles } from "../helpers/workspace"

test("only an additional matching line makes a full page incomplete", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeFile(join(root, "a.txt"), "hit\n".repeat(maxSearchMatches))
    const full = await searchFiles(workspace, "hit")
    assert.equal(full.truncated, false)
    assert.equal(full.matches.length, maxSearchMatches)
    assert.equal(full.matches.at(-1).line, maxSearchMatches)

    await writeFile(join(root, "src", "b.txt"), "hit")
    assert.deepEqual(await searchFiles(workspace, "hit"), {
        matches: full.matches,
        truncated: true,
        reason: "match-limit",
    })
})

test("search reaches files beyond the listing limit", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const src = join(root, "src")
    await createNamedFiles(src, maxListedEntries)
    await writeFile(join(src, "z.txt"), "needle")
    assert.deepEqual(await searchFiles(workspace, "needle", "src"), {
        matches: [{ path: "src/z.txt", line: 1, excerpt: "needle" }],
        truncated: false,
    })
})

test("the scan counts hidden entries and directories across the tree", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    // The fixture already contains src/ and src/index.ts.
    await createNamedFiles(join(root, "src"), maxScannedEntries - 2, ".env.")
    assert.deepEqual(await searchFiles(workspace, "missing"), {
        matches: [],
        truncated: true,
        reason: "scan-limit",
    })
    assert.deepEqual(await searchFiles(workspace, "missing", "src"), {
        matches: [],
        truncated: false,
    })
})

test("binary and nested files share one input budget, renewed on each search", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeProjectFiles(root, { "data/binary": Buffer.alloc(maxFileBytes) })
    const text = "a".repeat(maxFileBytes)
    for (let i = 1; i < maxSearchBytes / maxFileBytes; i++) {
        await writeProjectFiles(root, { [`data/nested/${i}`]: text })
    }
    assert.deepEqual(await searchFiles(workspace, "needle", "data"), {
        matches: [],
        truncated: false,
    })

    await writeProjectFiles(root, { "data/nested/z.txt": "needle" })
    assert.deepEqual(await searchFiles(workspace, "needle", "data"), {
        matches: [],
        truncated: true,
        reason: "input-limit",
    })
    const narrowed = await searchFiles(workspace, "needle", "data/nested")
    assert.equal(narrowed.truncated, false)
    assert.equal(narrowed.matches[0].path, "data/nested/z.txt")
})

test("a file larger than the remaining input budget leaves earlier hits intact", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeProjectFiles(root, {
        "data/.gitignore": "# local rules",
        "data/a.txt": "hit",
        "data/z.txt": "hit".padEnd(maxFileBytes - 3),
    })
    const text = "a".repeat(maxFileBytes)
    for (let i = 1; i < maxSearchBytes / maxFileBytes; i++) {
        await writeFile(join(root, "data", `b${i}`), text)
    }

    // Source files alone fit exactly. Reading the ignore rules also consumes bytes.
    assert.deepEqual(await searchFiles(workspace, "hit", "data"), {
        matches: [{ path: "data/a.txt", line: 1, excerpt: "hit" }],
        truncated: true,
        reason: "input-limit",
    })
})

test("the JSON limit accounts for metadata and whole multibyte matches", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const line = "🌱".repeat(maxExcerptCharacters)
    await writeFile(join(root, "plants.txt"), Array(maxSearchMatches).fill(line).join("\n"))
    const result = await searchFiles(workspace, "🌱")
    assert.equal(result.truncated, true)
    assert.equal(result.reason, "byte-limit")
    assert.equal(result.matches.at(-1).excerpt, line)
    assert.ok(Buffer.byteLength(JSON.stringify(result)) <= maxResultBytes)
    const larger = { ...result, matches: [...result.matches, result.matches.at(-1)] }
    assert.ok(Buffer.byteLength(JSON.stringify(larger)) > maxResultBytes)
})
