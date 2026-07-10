import { APICallError } from "ai"

const messages = {
    googleModel:
        "Google returned 404. Choose an available generateContent model with /model google <id>.",
    400: "Provider rejected the request (400). Check the model and prompt size.",
    401: "Authentication failed (401). Check the selected API key and restart.",
    402: "Provider credit or billing restriction (402). Check your account balance.",
    403: "Access denied (403). Check team and model permissions.",
    404: "Provider resource unavailable (404). Check the configured model ID.",
    408: "Provider request timed out (408). Try again.",
    424: "Upstream provider failed (424). Try again later.",
    429: "Rate limit exceeded (429). Wait before retrying.",
    dns: "Cannot resolve the provider hostname. Check DNS or VPN settings.",
    network: "Cannot reach the provider. Check your connection or proxy.",
    server: "Gateway or provider unavailable (5xx). Try again later.",
}

function classify(error: unknown, depth = 0): keyof typeof messages | undefined {
    if (!error || typeof error !== "object" || depth >= 6) return

    if (
        APICallError.isInstance(error) &&
        error.statusCode === 404 &&
        error.url.startsWith("https://generativelanguage.googleapis.com/")
    ) {
        return "googleModel"
    }

    // Gateway wrappers can report 500 even for a local DNS failure.
    if ("cause" in error) {
        const cause = classify(error.cause, depth + 1)
        if (cause) return cause
    }
    if ("code" in error && typeof error.code === "string") {
        if (["ENOTFOUND", "EAI_AGAIN"].includes(error.code)) return "dns"
        if (["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT"].includes(error.code)) {
            return "network"
        }
    }
    if ("statusCode" in error && typeof error.statusCode === "number") {
        const status = error.statusCode
        if (status >= 500 && status < 600) return "server"
        if (Object.hasOwn(messages, status)) return status as keyof typeof messages
    }
    return undefined
}

export function failedTurn(error: unknown) {
    const code = classify(error)
    return code
        ? ({ status: "failed", reason: messages[code] } as const)
        : ({ status: "failed" } as const)
}
