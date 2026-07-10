// Only display configuration errors authored by the CLI.
export class ConfigError extends Error {}

export function setupMessage(error: unknown) {
    if (error instanceof ConfigError) return error.message
    return "Setup failed. Check --provider, --model and your credentials."
}
