import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { z } from "zod"
import { launch } from "./launch"
import type { GoogleReply } from "./offline-google"

const partSchema = z.object({
    functionResponse: z.object({ response: z.record(z.string(), z.json()) }).optional(),
})
const declaration = z.object({ name: z.string() })
const recording = z.object({ stderrBytes: z.number(), body: z.string() })
const requestSchema = z.object({
    contents: z.array(z.object({ parts: z.array(partSchema) })),
    tools: z.array(z.object({ functionDeclarations: z.array(declaration) })).optional(),
})

function parseRequest(line: string) {
    const { body, stderrBytes } = recording.parse(JSON.parse(line))
    const { contents, tools } = requestSchema.parse(JSON.parse(body))
    const names = tools?.flatMap((tool) => tool.functionDeclarations.map(({ name }) => name)) ?? []
    const results = contents.flatMap((message) =>
        message.parts.flatMap((part) => part.functionResponse?.response ?? []),
    )
    return { body, names, results, stderrBytes }
}

type SessionOptions = {
    readonly cwd: string
    readonly commands: readonly string[]
    readonly replies: readonly GoogleReply[]
    readonly workspace?: boolean
}

export function launchGoogle(directory: string, options: SessionOptions) {
    // Only synthetic request bodies are recorded. Keep the log outside the workspace.
    const log = join(directory, "requests.jsonl")
    writeFileSync(log, "")
    const { stdout, stderr, status } = launch(directory, {
        cwd: options.cwd,
        commands: options.commands,
        args: options.workspace ? ["--workspace"] : [],
        preload: "tests/helpers/offline-google.ts",
        env: { GROT_TEST_REPLIES: JSON.stringify(options.replies), GROT_TEST_LOG: log },
    })
    assert.equal(status, 0, stderr)
    const requests = readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map(parseRequest)
    assert.equal(requests.length, options.replies.length, stdout)
    for (const { body } of requests) assert.ok(!body.includes(options.cwd))
    return { stdout, stderr, requests }
}
