import { parseArgs } from "node:util"
import { parseSelection } from "./model"

export function startup(args: string[], env: NodeJS.ProcessEnv) {
    const { values: flags } = parseArgs({
        args,
        options: {
            version: { type: "boolean", short: "v" },
            model: { type: "string" },
            provider: { type: "string" },
        },
    })

    if (flags.version) return "version"
    if (!flags.provider && !flags.model && !env.GROT_MODEL) {
        return undefined
    }

    const provider = flags.provider ?? env.GROT_PROVIDER ?? "gateway"
    let model = flags.model

    // A saved model belongs to its original provider.
    if (!flags.provider || flags.provider === env.GROT_PROVIDER) {
        model ??= env.GROT_MODEL
    }

    return parseSelection(provider, model ?? "")
}
