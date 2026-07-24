import type { ReadStream, WriteStream } from "node:tty"
import { providers, type Selection } from "@/configs/model"
import models from "../../../.generated/models.json" with { type: "json" }
import { pick } from "./picker"

export async function pickModel(input: ReadStream, output: WriteStream, current?: Selection) {
    const provider = await pick(
        input,
        output,
        "Choose a provider",
        providers.options,
        current?.provider,
    )
    if (!provider) return

    const selected = current?.provider === provider ? current.model : undefined
    const model = await pick(
        input,
        output,
        `Choose a model · ${provider}`,
        models[provider],
        selected,
    )
    return model ? { provider, model } : undefined
}
