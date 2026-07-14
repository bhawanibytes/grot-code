import { APICallError } from "ai"
import type { TurnOutcome } from "./types"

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

function networkMessage(code: unknown) {
    switch (code) {
        case "ENOTFOUND":
        case "EAI_AGAIN":
            return "Cannot resolve the provider hostname. Check DNS or VPN settings."
        case "ECONNRESET":
        case "ECONNREFUSED":
        case "ETIMEDOUT":
            return "Cannot reach the provider. Check your connection or proxy."
    }
    return undefined
}

function httpMessage(error: object) {
    if (!("statusCode" in error) || typeof error.statusCode !== "number") return

    const status = error.statusCode
    if (status >= 500 && status < 600) {
        return "Gateway or provider unavailable (5xx). Try again later."
    }

    if (status === 404 && APICallError.isInstance(error)) {
        if (error.url.startsWith("https://generativelanguage.googleapis.com/")) {
            return "Google returned 404. Choose an available generateContent model with /model google <id>."
        }
    }

    return httpMessages[status]
}

function failureReason(error: unknown) {
    const seen = new Set<object>()
    let reason: string | undefined

    // A gateway 500 may wrap a more useful local DNS error.
    while (error && typeof error === "object" && !seen.has(error)) {
        seen.add(error)
        const network = "code" in error ? networkMessage(error.code) : undefined
        reason = network ?? httpMessage(error) ?? reason
        error = "cause" in error ? error.cause : undefined
    }
    return reason
}

export function failedTurn(error: unknown): TurnOutcome {
    const reason = failureReason(error)
    if (reason) return { status: "failed", reason }
    return { status: "failed" }
}
