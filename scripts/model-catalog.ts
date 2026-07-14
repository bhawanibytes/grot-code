import { mkdirSync, writeFileSync } from "node:fs"
import ts from "typescript"

const source = "scripts/model-types.ts"
const nonChatModel =
    /(?:^|[-/])(audio|batch|embedding|image|nano-banana|realtime|tts|video)(?:-|$)/i

// Provider signatures accept custom strings too. Only named IDs belong in the picker.
function chatModelIds(type: ts.Type) {
    const members = type.isUnion() ? type.types : [type]
    const ids: string[] = []

    for (const member of members) {
        if (!member.isStringLiteral()) continue
        if (!nonChatModel.test(member.value)) ids.push(member.value)
    }
    return ids
}

function readSdkCatalog() {
    const program = ts.createProgram([source], {
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        skipLibCheck: true,
    })

    const file = program.getSourceFile(source)
    const models = file?.statements.find(
        (node) => ts.isTypeAliasDeclaration(node) && node.name.text === "Models",
    )
    if (!models) throw new Error(`Missing Models type in ${source}`)

    const checker = program.getTypeChecker()
    const providers = checker.getTypeAtLocation(models).getProperties()
    const catalog: Record<string, string[]> = {}

    for (const provider of providers) {
        const type = checker.getTypeOfSymbolAtLocation(provider, models)
        const ids = chatModelIds(type)
        if (!ids.length) throw new Error(`No SDK model IDs found for ${provider.name}`)
        catalog[provider.name] = ids
    }
    return catalog
}

const catalog = readSdkCatalog()
mkdirSync(".generated", { recursive: true })
writeFileSync(".generated/models.json", JSON.stringify(catalog))
