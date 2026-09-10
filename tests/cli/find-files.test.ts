import assert from "node:assert/strict"
import { test } from "node:test"
import { temporaryProject, writeProjectFiles } from "../helpers/workspace"
import { workspaceSession } from "../helpers/workspace-session"

test("the compiled CLI can discover a path and verify its implementation in two calls", async (t) => {
    const { root } = await temporaryProject(t)
    const path = "src/configs/env.ts"
    const schema = "const keySchema = z.string().trim().min(1)"
    const validation = "    const key = keySchema.safeParse(source.EXAMPLE_KEY)"
    await writeProjectFiles(root, {
        "README.md": "Environment variables are validated in src/settings.ts",
        "src/settings.ts": "// Moved to the configuration module",
        "src/index.ts": 'import { boot } from "./app"\nboot(process.env)',
        "src/app.ts": [
            'import { loadKey } from "./configs/env"',
            "export function boot(env: NodeJS.ProcessEnv) {",
            "    return loadKey(env)",
            "}",
        ].join("\n"),
        "src/configs/options.ts": "export const verbose = false",
        [path]: [
            'import { z } from "zod"',
            "",
            schema,
            "",
            "export function loadKey(source: NodeJS.ProcessEnv) {",
            validation,
            '    if (!key.success) throw new Error("Missing example key")',
            "    return key.data",
            "}",
        ].join("\n"),
        ".env.local": "private-marker",
        ".gitignore": "ignored/",
        "ignored/env.ts": "private-marker",
    })

    const question =
        "Where does this project validate environment variables? Show the relevant lines."
    const reply =
        "The schema is at src/configs/env.ts:3 and validation runs at src/configs/env.ts:6."
    const { requests, stdout, stderr } = await workspaceSession(
        t,
        root,
        [question, "Thanks."],
        [
            { name: "findFiles", args: { query: "env" } },
            { name: "readFile", args: { path } },
            reply,
            "You're welcome.",
        ],
    )

    const [initial, discovery, evidence, followUp] = requests
    assert.ok(initial?.names.includes("findFiles"))
    assert.ok(discovery)
    assert.deepEqual(discovery.results, [
        { name: "findFiles", content: { matches: [path], truncated: false } },
    ])
    assert.doesNotMatch(discovery.body, /keySchema|EXAMPLE_KEY/)
    assert.partialDeepStrictEqual(evidence?.results.at(-1), {
        name: "readFile",
        content: {
            path,
            lines: [
                { number: 3, text: schema },
                { number: 6, text: validation },
            ],
        },
    })
    assert.ok(stdout.includes(reply))
    assert.ok(followUp)
    assert.ok(followUp.body.includes(reply))
    assert.deepEqual(followUp.results, [])
    assert.doesNotMatch(followUp.body, /keySchema|EXAMPLE_KEY/)
    assert.doesNotMatch(
        JSON.stringify(requests) + stderr + stdout,
        /private-marker|ignored\/env|\.env\.local/,
    )
    assert.deepEqual(
        stderr.split("\n").filter((line) => /\] (inspect|search|read) /.test(line)),
        [`[workspace] inspect "${path}"`, `[workspace] read "${path}"`],
    )
    assert.match(stderr, /Tool calls 2\/4 · Model requests 3\/5/)
})
