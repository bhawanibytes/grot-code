import assert from "node:assert/strict"
import { test } from "node:test"
import { writeEnvironmentProject } from "../helpers/environment-project"
import { temporaryProject } from "../helpers/workspace"
import { workspaceSession } from "../helpers/workspace-session"

test("the compiled CLI can discover a path and verify its implementation in two calls", async (t) => {
    const { root } = await temporaryProject(t)
    const { path, schema, validation, question, reply } = await writeEnvironmentProject(root)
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

test("the CLI can recover an empty answer without rereading files or exposing the retry", async (t) => {
    const { root } = await temporaryProject(t)
    const { path, question, reply } = await writeEnvironmentProject(root)
    const { requests, stdout, stderr } = await workspaceSession(
        t,
        root,
        [question, "Thanks."],
        [
            { name: "findFiles", args: { query: "env" } },
            { name: "readFile", args: { path } },
            "   ",
            reply,
            "You're welcome.",
        ],
    )

    const retry = requests[3]
    assert.ok(retry)
    assert.deepEqual(retry.names, [])
    assert.deepEqual(retry.results, requests[2]?.results)
    assert.equal(retry.body.match(/workspace results above/g)?.length, 1)
    assert.doesNotMatch(requests[2]?.body ?? "", /workspace results above/)
    assert.doesNotMatch(requests[4]?.body ?? "", /workspace results above/)
    assert.match(retry.body, /keySchema.safeParse/)
    assert.equal(stdout.split(reply).length, 2)
    assert.doesNotMatch(stdout, /no answer text|limit reached/)
    assert.match(stderr, /Tool calls 2\/4 · Model requests 4\/5/)
    assert.equal(stderr.match(/\[workspace\] read /g)?.length, 1)
    assert.deepEqual(requests[4]?.results, [])
})
