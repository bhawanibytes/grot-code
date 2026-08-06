import type { ReadStream, WriteStream } from "node:tty"
import { providers, type Selection } from "@/configs/model"
import models from "../../../.generated/models.json" with { type: "json" }
import { pick } from "./picker"

export async function pickModel(input: ReadStream, output: WriteStream, current?: Selection) {
    const provider = await pick(input, output, {
        title: "Choose a provider",
        options: providers.options,
        selected: current?.provider,
    })
    if (!provider) return

    const model = await pick(input, output, {
        title: `Choose a model · ${provider}`,
        options: models[provider],
        selected: current?.provider === provider ? current.model : undefined,
    })
    if (!model) return
    return { provider, model }
}
