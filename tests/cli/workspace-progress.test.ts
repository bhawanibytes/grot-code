import assert from "node:assert/strict"
import { test } from "node:test"
import { createActivityGroups } from "@/cli/render/workspace-group"
import { startLoading } from "@/cli/terminal/loading"
import { createWorkspaceProgress } from "@/cli/terminal/workspace-progress"
import { terminalOutput } from "../helpers/terminal-output"

test("only consecutive searches and inspections in the same directory share a heading", () => {
    const lines: string[] = []
    const groups = createActivityGroups((line) => lines.push(line))
    groups.append({ action: "list", path: "." }, 80)
    groups.append({ action: "inspect", path: "README.md" }, 80)
    groups.append({ action: "search", path: "README.md" }, 80)
    groups.append({ action: "search", path: "src/a.ts" }, 80)
    groups.append({ action: "search", path: "src/b.ts" }, 80)
    groups.append({ action: "search", path: "src/a.ts" }, 80)
    groups.append({ action: "read", path: "src/a.ts" }, 80)
    groups.append({ action: "search", path: "src/b.ts" }, 80)
    groups.finish()

    assert.deepEqual(lines, [
        '  Listed  "."',
        '  Inspected  "."',
        '    "README.md"',
        '  Searched  "."',
        '    "README.md"',
        '  Searched  "src"',
        '    "a.ts" · "b.ts" · "a.ts"',
        '  Read  "src/a.ts"',
        '  Searched  "src"',
        '    "b.ts"',
    ])
})

test("narrow rows retain full names, Unicode and escaped terminal controls", () => {
    const lines: string[] = []
    const groups = createActivityGroups((line) => lines.push(line))
    groups.append({ action: "search", path: "a.ts" }, 80)
    groups.append({ action: "search", path: "b.ts" }, 16)
    groups.append({ action: "search", path: "資料/long-file-name.ts" }, 8)
    groups.append({ action: "inspect", path: 'dir\n\x1b[2J/a"\t\u202e.ts' }, 1)
    groups.finish()

    assert.deepEqual(lines, [
        '  Searched  "."',
        '    "a.ts"',
        '    "b.ts"',
        '  Searched  "資料"',
        '    "long-file-name.ts"',
        '  Inspected  "dir\\n\\u001b[2J"',
        '    "a\\"\\t\\u{202e}.ts"',
    ])
})

test("the spinner flushes pending files before redrawing and usage follows the final row", (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] })
    const { stream, read } = terminalOutput(80)
    const progress = createWorkspaceProgress(stream)
    const stop = startLoading(stream, progress)
    progress.onActivity({ action: "search", path: "src/a.ts" })
    t.mock.timers.tick(100)
    progress.onActivity({ action: "search", path: "src/b.ts" })
    progress.onUsage({ toolCalls: 2, unsuccessful: 1, modelRequests: 3 })
    stop()

    const output = read()
    assert.match(output, /Waiting for reply.*Searched {2}"src"\n {4}"a.ts"\n.*Searching files/)
    assert.equal(output.match(/Searched/g)?.length, 1)
    assert.ok(
        output.endsWith('    "b.ts"\n  ✓ 2/4 tool calls (1 unsuccessful) · 3/5 model requests\n\n'),
    )
})

test("stopping without usage flushes once, stops the spinner and resets the next turn", (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] })
    const { stream, read } = terminalOutput(24)
    const progress = createWorkspaceProgress(stream)
    const stop = startLoading(stream, progress)
    progress.onActivity({ action: "inspect", path: "src/first.ts" })
    stop()
    stop()

    const output = read()
    assert.ok(output.endsWith('  Inspected  "src"\n    "first.ts"\n'))
    assert.doesNotMatch(output, /tool calls/)
    t.mock.timers.tick(500)
    assert.equal(read(), output)

    const finish = startLoading(stream, progress)
    progress.onActivity({ action: "inspect", path: "src/second.ts" })
    finish()
    assert.match(
        read().slice(output.length),
        /Waiting… {2}Ctrl\+C.*Inspected {2}"src"\n {4}"second.ts"/,
    )
})

test("a narrow terminal shortens the cancel hint and puts usage on two lines", () => {
    const { stream, read } = terminalOutput(36)
    const progress = createWorkspaceProgress(stream)
    const stop = startLoading(stream, progress)
    progress.onUsage({ toolCalls: 1, unsuccessful: 0, modelRequests: 2 })
    stop()
    assert.equal(
        read(),
        "⠋ Waiting for reply…  Ctrl+C  ✓ 1/4 tool calls\n    2/5 model requests\n\n",
    )
})
