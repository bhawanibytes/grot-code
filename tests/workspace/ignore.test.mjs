import assert from "node:assert/strict"
import { symlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { maxFileBytes } from "@/configs/workspace"
import { readWorkspaceFile, resolveWorkspacePath } from "@/modules/workspace/paths"
import { createWorkspace } from "@/modules/workspace/root"
import { temporaryProject, visibleFiles, writeProjectFiles } from "../helpers/workspace"

test("root and nested rules give discovery and direct reads the same results", async (t) => {
    const { root } = await temporaryProject(t)
    await writeProjectFiles(root, {
        ".gitignore": "*.log\ncache/\n!cache/keep.ts\nout/\n",
        "cache/keep.ts": "hidden",
        "cache/.gitignore": "!keep.ts",
        "debug.log": "hidden",
        "src/.gitignore": "!keep.log\n/private.ts\n!out/\n",
        "src/debug.log": "hidden",
        "src/keep.log": "allowed",
        "src/private.ts": "hidden",
        "src/sub/private.ts": "allowed",
        "src/sub/keep.log": "allowed",
        "src/out/public.ts": "allowed",
        "src/out/debug.log": "hidden",
    })
    const workspace = await createWorkspace(root)
    const visible = [
        "src/index.ts",
        "src/keep.log",
        "src/out/public.ts",
        "src/sub/keep.log",
        "src/sub/private.ts",
    ]
    assert.deepEqual(await visibleFiles(workspace), visible)
    for (const path of visible) {
        assert.equal((await readWorkspaceFile(workspace, path))?.path, path)
    }
    for (const path of ["cache/keep.ts", "src/private.ts", "src/out/debug.log", "debug.log"]) {
        assert.equal(await readWorkspaceFile(workspace, path), undefined, path)
    }
})

test("nested rules handle literal directory names and stay inside their own tree", async (t) => {
    const { root } = await temporaryProject(t)
    await writeProjectFiles(root, {
        "src/[id]/.gitignore": "# comment\r\n/hidden.txt\r\n*.tmp\r\n\\!literal\r\n",
        "src/[id]/hidden.txt": "hidden",
        "src/[id]/sub/debug.tmp": "hidden",
        "src/[id]/!literal": "hidden",
        "src/[id]/sub/hidden.txt": "allowed",
        "src/hidden.txt": "allowed",
    })
    const workspace = await createWorkspace(root)
    assert.deepEqual(await visibleFiles(workspace), [
        "src/[id]/sub/hidden.txt",
        "src/hidden.txt",
        "src/index.ts",
    ])
})

test("negation cannot expose sensitive names at any depth", async (t) => {
    const { root } = await temporaryProject(t)
    const blocked = [
        ".env",
        "src/.ENV.local",
        "src/.env.example",
        "src/.npmrc",
        "src/keys/private.PEM",
        "src/private.key",
        "src/node_modules/lib/source.js",
        "src/.git/config",
    ]
    await writeProjectFiles(root, {
        ".gitignore": "!**/*\n!.env\n",
        "src/.gitignore": "!.env.*\n!*.key\n!node_modules/\n",
        "src/.environment": "allowed",
        ...Object.fromEntries(blocked.map((path) => [path, "hidden"])),
    })
    const workspace = await createWorkspace(root)
    assert.deepEqual(await visibleFiles(workspace), ["src/.environment", "src/index.ts"])
    for (const path of [...blocked, ".gitignore", "src/.gitignore"]) {
        assert.equal(await resolveWorkspacePath(workspace, path), undefined, path)
        assert.equal(await readWorkspaceFile(workspace, path), undefined, path)
    }
})

test("an unsafe ignore file blocks its subtree and leaves siblings available", async (t) => {
    const { root, sibling } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    await writeFile(join(root, "visible.ts"), "allowed")
    await symlink(join(sibling, "outside.txt"), join(root, "src", ".gitignore"), "file")

    assert.deepEqual(await visibleFiles(workspace), ["visible.ts"])
    assert.equal(await resolveWorkspacePath(workspace, "src"), undefined)
    assert.equal(await readWorkspaceFile(workspace, "src/index.ts"), undefined)
})

test("changes to ignore files take effect before the next read", async (t) => {
    const { root } = await temporaryProject(t)
    const workspace = await createWorkspace(root)
    const rules = join(root, ".gitignore")
    assert.ok(await readWorkspaceFile(workspace, "src/index.ts"))

    for (const contents of ["*.ts", Buffer.from([0xff]), Buffer.alloc(maxFileBytes + 1, 32)]) {
        await writeFile(rules, contents)
        assert.equal(await readWorkspaceFile(workspace, "src/index.ts"), undefined)
    }
    await writeFile(rules, "")
    assert.ok(await readWorkspaceFile(workspace, "src/index.ts"))
})
