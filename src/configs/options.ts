import { parseArgs } from "node:util"
import { parseSelection } from "./model"

function initialSelection(
    providerFlag: string | undefined,
    modelFlag: string | undefined,
    env: NodeJS.ProcessEnv,
) {
    if (!(providerFlag || modelFlag || env.GROT_MODEL)) return
    const provider = providerFlag ?? env.GROT_PROVIDER ?? "gateway"
    // Only use the environment model when it belongs to the selected provider.
    const defaultModel =
        !providerFlag || providerFlag === env.GROT_PROVIDER ? env.GROT_MODEL : undefined
    return parseSelection(provider, modelFlag ?? defaultModel ?? "")
}

export function startup(args: string[], env: NodeJS.ProcessEnv) {
    const { values: flags } = parseArgs({
        args,
        options: {
            version: { type: "boolean", short: "v" },
            workspace: { type: "boolean", default: false },
            model: { type: "string" },
            provider: { type: "string" },
        },
    })

    if (flags.version) return "version"
    return {
        workspace: flags.workspace,
        selection: initialSelection(flags.provider, flags.model, env),
    }
}
