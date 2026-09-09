import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"
import {
    maxFileBytes,
    maxListedEntries,
    maxResultBytes,
    maxScannedEntries,
    maxSearchBytes,
    maxSearchMatches,
} from "@/configs/workspace"
import { findFiles } from "@/modules/workspace/find-files"
import { createNamedFiles, tracedProject, writeProjectFiles } from "../helpers/workspace"

test("matches beyond the listing page count toward the same result limit", async (t) => {
    const { root, workspace } = await tracedProject(t)
    await createNamedFiles(root, maxListedEntries)
    const matches = await createNamedFiles(root, maxSearchMatches, "match")
    assert.deepEqual(await findFiles(workspace, "match"), { matches, truncated: false })

    await writeProjectFiles(root, { "src/match.ts": "" })
    assert.deepEqual(await findFiles(workspace, "match"), {
        matches,
        truncated: true,
        reason: "match-limit",
    })
})

test("a scan stopped by hidden entries reports an incomplete result even with no matches", async (t) => {
    const { root, workspace } = await tracedProject(t)
    // The project already contains src/ and src/index.ts.
    await createNamedFiles(join(root, "src"), maxScannedEntries - 2, ".env.")
    assert.deepEqual(await findFiles(workspace, "missing"), {
        matches: [],
        truncated: true,
        reason: "scan-limit",
    })
})

test("only candidate files and ignore rules use the file input budget", async (t) => {
    const { root, workspace } = await tracedProject(t)
    const text = "x".repeat(maxFileBytes)
    const matches: string[] = []
    await writeProjectFiles(root, { "a-unrelated.ts": text })
    for (let index = 0; index < maxSearchBytes / maxFileBytes; index++) {
        const path = `env-${index}.ts`
        matches.push(path)
        await writeProjectFiles(root, { [path]: text })
    }
    assert.deepEqual(await findFiles(workspace, "env"), { matches, truncated: false })
    await writeProjectFiles(root, { "src/env.ts": "more" })
    assert.deepEqual(await findFiles(workspace, "env"), {
        matches,
        truncated: true,
        reason: "input-limit",
    })
    assert.deepEqual(await findFiles(workspace, "env", "src"), {
        matches: ["src/env.ts"],
        truncated: false,
    })
})

test("the JSON limit preserves complete Unicode paths and truncation metadata", async (t) => {
    const { root, workspace } = await tracedProject(t)
    const segment = "界".repeat(65)
    const directory = `${segment}/${segment}`
    await writeProjectFiles(root, { [`${directory}/index.ts`]: "" })
    const names = await createNamedFiles(join(root, directory), maxSearchMatches, "env")
    const paths = names.map((name) => `${directory}/${name}`)
    const result = await findFiles(workspace, "env")
    assert.equal(result?.truncated, true)
    assert.equal(result.reason, "byte-limit")
    assert.deepEqual(result.matches, paths.slice(0, result.matches.length))
    assert.ok(Buffer.byteLength(JSON.stringify(result)) <= maxResultBytes)
    const larger = { ...result, matches: paths.slice(0, result.matches.length + 1) }
    assert.ok(Buffer.byteLength(JSON.stringify(larger)) > maxResultBytes)
})
