import assert from "node:assert/strict"
import { symlink } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { maxFileBytes } from "@/configs/workspace"
import { findFiles } from "@/modules/workspace/find-files"
import type { WorkspaceActivity } from "@/modules/workspace/root"
import { tracedProject, writeProjectFiles } from "../helpers/workspace"

test("findFiles inspects matching paths only and returns no file contents", async (t) => {
    const { root, workspace, events } = await tracedProject(t)
    await writeProjectFiles(root, {
        "README.md": "env is configured elsewhere",
        "src/configs/env.ts": "const schema = validate(source)",
        "src/configs/model.ts": "env",
        "src/ENV.ts": "uppercase",
    })

    assert.deepEqual(await findFiles(workspace, "env"), {
        matches: ["src/configs/env.ts"],
        truncated: false,
    })
    assert.deepEqual(events, [
        { action: "list", path: "." },
        { action: "list", path: "src" },
        { action: "list", path: "src/configs" },
        { action: "inspect", path: "src/configs/env.ts" },
    ])
})

test("literal path fragments match in breadth-first order within the selected subtree", async (t) => {
    const { root, workspace } = await tracedProject(t)
    await writeProjectFiles(root, {
        "z.env.ts": "",
        "src/sub/env.ts": "",
        "src/env.ts": "",
        "src/env/other.ts": "",
        "src/a.env.ts": "",
        "src/aXenv.ts": "",
    })
    assert.deepEqual(await findFiles(workspace, "env"), {
        matches: [
            "z.env.ts",
            "src/a.env.ts",
            "src/aXenv.ts",
            "src/env.ts",
            "src/env/other.ts",
            "src/sub/env.ts",
        ],
        truncated: false,
    })
    assert.deepEqual(await findFiles(workspace, ".env", "./src/"), {
        matches: ["src/a.env.ts"],
        truncated: false,
    })
    assert.deepEqual(await findFiles(workspace, "sub/env.ts", "src"), {
        matches: ["src/sub/env.ts"],
        truncated: false,
    })
    assert.deepEqual(await findFiles(workspace, "*.ts"), { matches: [], truncated: false })
})

test("blocked, ignored and non-text candidates stay out of results and activity", async (t) => {
    const { root, sibling, workspace, events } = await tracedProject(t)
    await writeProjectFiles(root, {
        ".gitignore": "blocked/\n*.log\n",
        "blocked/env.ts": "ignored",
        "src/.gitignore": "!env.log\n!.env.local\n",
        "src/env.log": "visible",
        "src/other-env.log": "ignored",
        "src/.env.local": "protected",
        "src/env.key": "protected",
        "node_modules/env.ts": "dependency",
        "env.bin": Buffer.from([0]),
        "env.invalid": Buffer.from([255]),
        "env.large": "x".repeat(maxFileBytes + 1),
    })
    await writeProjectFiles(sibling, { "env.ts": "outside" })
    await symlink(sibling, join(root, "env-link"), "dir")
    await symlink(join(root, "src/env.log"), join(root, "env-alias"), "file")

    for (const directory of [
        "blocked",
        "env-link",
        "node_modules",
        "../project-copy",
        sibling,
        "src/index.ts",
        "missing",
        "src\0",
    ]) {
        assert.equal(await findFiles(workspace, "env", directory), undefined)
    }
    assert.deepEqual(events, [])
    assert.deepEqual(await findFiles(workspace, "env"), {
        matches: ["src/env.log"],
        truncated: false,
    })
    assert.deepEqual(events, [
        { action: "list", path: "." },
        { action: "list", path: "src" },
        { action: "inspect", path: "src/env.log" },
    ])
})

test("invalid arguments exit before traversal and cancellation stops pending checks", async (t) => {
    const { workspace, events } = await tracedProject(t)
    const aborted = { ...workspace, signal: AbortSignal.abort() }
    assert.equal(await findFiles(aborted, ""), undefined)
    assert.equal(await findFiles(aborted, "index", ""), undefined)
    await assert.rejects(findFiles(aborted, "index"), { name: "AbortError" })

    const controller = new AbortController()
    function onActivity(event: WorkspaceActivity) {
        events.push(event)
        controller.abort()
    }
    const turn = { ...workspace, signal: controller.signal, onActivity }
    await assert.rejects(findFiles(turn, "index", "src"), { name: "AbortError" })
    assert.deepEqual(events, [{ action: "list", path: "src" }])
})
