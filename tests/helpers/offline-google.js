// Preloaded only in a test subprocess. No request leaves the process.
function reply(request) {
    const tools = request.tools?.flatMap((tool) => tool.functionDeclarations ?? []) ?? []
    if (!tools.length) return { text: "Chat only." }
    const names = tools.map((tool) => tool.name)
    if (!names.includes("searchFiles")) throw new Error("Missing search tool")

    const parts = request.contents.flatMap((message) => message.parts)
    const result = parts.find((part) => part.functionResponse)?.functionResponse
    if (!result) return { functionCall: { name: "searchFiles", args: { query: "validateInput" } } }

    const evidence = JSON.stringify(result.response)
    if (!evidence.includes("src/validate.ts") || !evidence.includes("validateInput(value)")) {
        throw new Error("Expected source evidence")
    }
    return { text: "See src/validate.ts:2." }
}

globalThis.fetch = async (_url, init) => {
    if (init.body.includes(process.cwd()) || init.body.includes("protected-marker")) {
        throw new Error("Unexpected local data")
    }
    const part = reply(JSON.parse(init.body))
    const content = { role: "model", parts: [part] }
    const chunk = { candidates: [{ index: 0, content, finishReason: "STOP" }] }
    return new Response(`data: ${JSON.stringify(chunk)}\n\n`, {
        headers: { "content-type": "text/event-stream" },
    })
}
