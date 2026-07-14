// Only configuration messages created here are safe to display.
const safeMessage = Symbol("configuration message")

export function configError(message: string) {
    return Object.assign(new Error(message), { [safeMessage]: true })
}

export function setupMessage(error: unknown) {
    if (error instanceof Error && safeMessage in error) return error.message
    return "Setup failed. Check --provider, --model and your credentials."
}
