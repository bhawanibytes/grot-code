import assert from "node:assert/strict"
import { symlink } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { maxExcerptCharacters, maxFileBytes } from "@/configs/workspace"
import { createWorkspace } from "@/modules/workspace/root"
import { searchFiles } from "@/modules/workspace/search-files"
import { temporaryProject, writeProjectFiles } from "../helpers/workspace"

test("search reports each matching line once, in stable breadth-first order", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeProjectFiles(root, {
        "src/sub/b.ts": "a.b\nA.B\naxb",
        "src/a.ts": "before\r\n\r\na.b a.b\rend",
        "z.ts": "a.b",
    })
    const matches = [
        { path: "z.ts", line: 1, excerpt: "a.b" },
        { path: "src/a.ts", line: 3, excerpt: "a.b a.b" },
        { path: "src/sub/b.ts", line: 1, excerpt: "a.b" },
    ]
    assert.deepEqual(await searchFiles(workspace, "a.b"), { matches, truncated: false })
    assert.deepEqual(await searchFiles(workspace, "a.b", "./src/"), {
        matches: matches.slice(1),
        truncated: false,
    })
    assert.deepEqual(await searchFiles(workspace, ".*"), { matches: [], truncated: false })
})

test("invalid input never touches the workspace", async () => {
    const workspace = {
        get root() {
            throw new Error("unexpected workspace access")
        },
    }
    for (const query of ["", null, undefined, 1, /pattern/]) {
        assert.equal(await searchFiles(workspace, query), undefined)
    }
    assert.equal(await searchFiles(workspace, "needle", ""), undefined)
})

test("recursive search and direct directory requests enforce the same access policy", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeProjectFiles(root, {
        ".gitignore": "blocked/\n*.log\n",
        "blocked/private.ts": "marker",
        "src/.gitignore": "!keep.log\nsecret.ts\n!.env.*\n",
        "src/keep.log": "marker",
        "src/hidden.log": "marker",
        "src/secret.ts": "marker",
        "src/.env.local": "marker",
        "src/private.key": "marker",
        "src/node_modules/lib/file": "marker",
        binary: "marker\0",
        invalid: Buffer.from([109, 97, 114, 107, 101, 114, 255]),
        oversized: "marker".padEnd(maxFileBytes + 1),
    })
    await writeProjectFiles(sibling, { "outside.txt": "marker" })
    await symlink(sibling, join(root, "outside"), "dir")
    await symlink(join(root, "src", "keep.log"), join(root, "alias"), "file")
    assert.deepEqual(await searchFiles(workspace, "marker"), {
        matches: [{ path: "src/keep.log", line: 1, excerpt: "marker" }],
        truncated: false,
    })
    for (const path of [
        "blocked",
        "src/node_modules",
        "outside",
        sibling,
        "../project-copy",
        "missing",
        "src/index.ts",
    ]) {
        assert.equal(await searchFiles(workspace, "marker", path), undefined, path)
    }
})

test("long lines keep the literal match in a short Unicode excerpt", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const padding = "🌱".repeat(300)
    await writeProjectFiles(root, { "long.txt": [padding, "needle", padding].join("") })
    const result = await searchFiles(workspace, "needle")
    assert.equal(result.truncated, false)
    const [{ excerpt }] = result.matches
    assert.ok(excerpt.includes("needle"))
    assert.ok(excerpt.isWellFormed())
    assert.equal(Array.from(excerpt).length, maxExcerptCharacters)
})
