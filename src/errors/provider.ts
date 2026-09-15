const httpMessages: Partial<Record<number, string>> = {
    400: "Provider rejected the request (400). Check the model and prompt size.",
    401: "Authentication failed (401). Check the selected API key and restart.",
    402: "Provider credit or billing restriction (402). Check your account balance.",
    403: "Access denied (403). Check team and model permissions.",
    404: "Provider resource unavailable (404). Check the configured model ID.",
    408: "Provider request timed out (408). Try again.",
    424: "Upstream provider failed (424). Try again later.",
    429: "Rate limit exceeded (429). Wait before retrying.",
}

const dnsFailure = "Cannot resolve the provider hostname. Check DNS or VPN settings."
const connectionFailure = "Cannot reach the provider. Check your connection or proxy."

const networkMessages = new Map([
    ["ENOTFOUND", dnsFailure],
    ["EAI_AGAIN", dnsFailure],
    ["ECONNRESET", connectionFailure],
    ["ECONNREFUSED", connectionFailure],
    ["ETIMEDOUT", connectionFailure],
])

function networkMessage(error: object) {
    if (!("code" in error) || typeof error.code !== "string") return
    return networkMessages.get(error.code)
}

function httpMessage(error: object) {
    if (!("statusCode" in error) || typeof error.statusCode !== "number") return

    const status = error.statusCode
    if (status >= 500 && status < 600) {
        return "Gateway or provider unavailable (5xx). Try again later."
    }

    if (
        status === 404 &&
        "url" in error &&
        typeof error.url === "string" &&
        error.url.startsWith("https://generativelanguage.googleapis.com/")
    ) {
        return "Google returned 404. Choose an available generateContent model with /model google <id>."
    }

    return httpMessages[status]
}

const safeWorkspaceError = Symbol("workspace error")

export function emptyWorkspaceReply() {
    const message = "The model returned no answer text. Try a narrower question or another model."
    return Object.assign(new Error(message), { [safeWorkspaceError]: true })
}

export function workspaceFailure(error: unknown, limitReached: boolean) {
    const fallback = limitReached
        ? "Workspace limit reached without a final answer. Try a narrower question."
        : "Workspace request failed."
    const reason = failureReason(error) ?? fallback
    const message = `${reason} Restart without --workspace to retry in chat mode.`
    return Object.assign(new Error(message), { [safeWorkspaceError]: true })
}

export function failureReason(error: unknown): string | undefined {
    if (error instanceof Error && safeWorkspaceError in error) return error.message
    const seen = new Set<object>()
    let reason: string | undefined
    let current = error

    // A gateway 500 may wrap a more useful local DNS error.
    while (current && typeof current === "object" && !seen.has(current)) {
        seen.add(current)
        reason = networkMessage(current) ?? httpMessage(current) ?? reason
        if (!("cause" in current)) break
        current = current.cause
    }
    return reason
}
